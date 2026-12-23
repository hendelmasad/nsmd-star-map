import { STARS } from "./data.mjs";
import { paint, dist, rad } from "./renderer.mjs";

export const ID = "nsmd-star-map";
const { ApplicationV2 } = foundry.applications.api;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const setting = k => game.settings.get(ID, k);

/** FTL speed in multiples of light: 2 x F cubed (F2 = 16c, F5 = 250c). */
export const speed = f => 2 * f ** 3;
const days = (d, f) => d / speed(f) * 365.25;
function duration(n) {
  if (n < .05) return "None";
  if (n < 1) return `${Math.round(n * 24)} hours`;
  const r = Math.round(n);
  if (r < 730) return `${r} ${r === 1 ? "day" : "days"}`;
  return `${(n / 365.25).toFixed(1)} years`;
}
const height = z => Math.abs(z) < .05 ? "In the plane" : `${Math.abs(z).toFixed(1)} ly ${z > 0 ? "above" : "below"}`;
const COLOURS = {
  yellow: ["Yellow star", "#ffe39a", 1], orange: ["Orange star", "#ffb877", .3], red: ["Red dwarf", "#ff8a5c", .01],
  giant: ["Orange giant", "#ffb877", 100], white: ["White star", "#e6eeff", 20], blue: ["Blue-white star", "#a9c4ff", 120],
  none: ["No star", "#d9cfe0", 0]
};

/** Built-in stars plus the GM's edits and additions. Players never receive hidden stars here. */
export function stars() {
  const edits = setting("edits") ?? {}, shown = setting("visibility") ?? {};
  const all = STARS.map(s => ({ ...s, ...(edits[s.n] ?? {}) }));
  for (const [n, e] of Object.entries(edits)) if (e.custom) all.push({ ...e, n });
  for (const s of all) s.hidden = shown[s.n] === undefined ? !!s.gm : !shown[s.n];
  return game.user.isGM ? all : all.filter(s => !s.hidden);
}

export class StarMap extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: ID, classes: [ID],
    window: { title: "Star Map: 100 Light-Years", icon: "fa-solid fa-star", resizable: true },
    position: { width: 1080, height: 720 }
  };

  view = { az: 236, el: 20, V: 104, sel: "Sol", from: "Sol", f: 5, spin: false, major: true, drop: true };
  #mem = {}; #last = []; #need = true; #settle = 0; #goal = null; #raf = 0; #ro = null; #W = 0; #H = 0; #new = false;

  static show(view) {
    const app = foundry.applications.instances.get(ID) ?? new StarMap();
    if (view) app.setView(view);
    app.render({ force: true });
    return app;
  }
  static toggle() {
    const app = foundry.applications.instances.get(ID);
    return app ? app.close() : StarMap.show();
  }

  setView(v) {
    Object.assign(this.view, v, { spin: false });
    this.#goal = null;
    if (this.rendered) this.refresh();
  }

  $(k) { return this.element?.querySelector(`[data-k="${k}"]`); }
  star(n) { return this.list.find(s => s.n === n) ?? this.list.find(s => s.n === "Sol") ?? this.list[0]; }

  async _renderHTML() {
    const el = document.createElement("div");
    el.className = "nsm-body";
    const gm = game.user.isGM, tog = (k, t) => `<button type="button" data-t="${k}">${t}</button>`;
    el.innerHTML = `
<div class="nsm-sky"><canvas data-k="map" tabindex="0" aria-label="Rotatable star map. Arrow keys turn it, plus and minus zoom."></canvas></div>
<aside>
  <header><h2 data-k="name"></h2><p data-k="kind"></p></header>
  <p><span data-k="note"></span> <span data-k="type" class="soft"></span></p>
  <label>Star<select data-k="sel"></select></label>
  <div class="row"><label>Travelling from<select data-k="from"></select></label>
  <label class="drive">Drive<select data-k="f">${[1,2,3,4,5,6,7,8,9,10].map(f => `<option value="${f}">F${f}, ${speed(f).toLocaleString()}c</option>`).join("")}</select></label></div>
  <dl data-k="facts"></dl>
  <button type="button" data-a="chat"><i class="fa-solid fa-comment"></i> Post route to chat</button>
  ${gm ? `<button type="button" data-a="share"><i class="fa-solid fa-eye"></i> Show this view to players</button>` : ""}
  <div class="row"><button type="button" data-a="all">100 ly</button><button type="button" data-a="gfc">GFC bubble</button><button type="button" data-a="top">From above</button></div>
  <div class="row">${tog("spin", "Rotate")}${tog("major", "Major stars")}${tog("drop", "Height lines")}</div>
  ${gm ? `<details data-k="edit"><summary>GM: edit or add a star</summary>
    <label class="check"><input type="checkbox" data-e="shown"> Visible to players</label>
    <label>Star name<input type="text" data-e="n"></label>
    <label>Place name<input type="text" data-e="p"></label>
    <label>Kind<input type="text" data-e="k" placeholder="Colony, outpost, ruins"></label>
    <div class="row pos"><label>Bearing<input type="number" step="any" data-e="b"></label><label>Lateral<input type="number" step="any" min="0" data-e="lat"></label><label>Height<input type="number" step="any" data-e="z"></label></div>
    <label class="pos">Star colour<select data-e="c">${Object.entries(COLOURS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}</select></label>
    <label>Description<textarea rows="3" data-e="o"></textarea></label>
    <div class="row"><button type="button" data-a="save">Save</button><button type="button" data-a="new">New star</button><button type="button" data-a="reset"></button></div>
  </details>` : ""}
</aside>`;
    return el;
  }
  _replaceHTML(result, content) { content.replaceChildren(result); }

  _onRender() {
    const el = this.element, S = this.view, cv = this.$("map");
    this.#stop();
    for (const k of ["sel", "from"]) this.$(k).onchange = e => { S[k] = e.target.value; k === "sel" ? this.pick(S.sel) : this.info(); };
    this.$("f").onchange = e => { S.f = Number(e.target.value); this.info(); };
    for (const b of el.querySelectorAll("[data-t]")) b.onclick = () => { S[b.dataset.t] = !S[b.dataset.t]; this.#toggles(); };
    const act = {
      all: () => this.#goal = { V: 104, el: 20 }, gfc: () => this.#goal = { V: 32, el: 24 },
      top: () => { S.spin = false; S.az = ((S.az % 360) + 360) % 360; this.#goal = { el: 89.9, az: 270 }; this.#toggles(); },
      chat: () => this.post(), share: () => this.share(), save: () => this.save(), new: () => this.blank(), reset: () => this.reset()
    };
    for (const b of el.querySelectorAll("[data-a]")) b.onclick = () => act[b.dataset.a]();

    const zoom = f => { this.#goal = null; S.V = Math.max(9.5, Math.min(150, S.V * f)); this.#need = true; };
    const turn = (dx, dy) => { S.spin = false; this.#goal = null; S.az -= dx; S.el = Math.max(-89.9, Math.min(89.9, S.el + dy)); this.#toggles(); };
    const pts = new Map(); let moved = 0, gap = 0;
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; };
    cv.onpointermove = e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / n); gap = n; moved = 99; return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved > 5) turn(dx * .35, dy * .3);
    };
    cv.onpointerup = cv.onpointercancel = e => {
      pts.delete(e.pointerId); gap = 0; if (moved > 5 || e.type === "pointercancel") return;
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let n = null, m = 26;
      for (const { s, q } of this.#last) {
        const l = this.#mem[s.n], t = l?.x != null ? Math.hypot((q.x + l.x - x) * .4, q.y + l.y - y) : 99, k = Math.min(Math.hypot(q.x - x, q.y - y), t);
        if (k < m) { m = k; n = s.n; }
      }
      if (n) this.pick(n);
    };
    cv.addEventListener("wheel", e => { e.preventDefault(); e.stopPropagation(); zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
    cv.onkeydown = e => {
      const k = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[e.key];
      if (k) turn(...k); else if (e.key === "+" || e.key === "=") zoom(.88); else if (e.key === "-") zoom(1.14); else return;
      e.preventDefault(); e.stopPropagation();
    };
    this.#ro = new ResizeObserver(() => {
      const b = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      if (!b.width || !b.height) return;
      this.#W = b.width; this.#H = b.height; cv.width = b.width * d; cv.height = b.height * d;
      cv.getContext("2d").setTransform(d, 0, 0, d, 0, 0); this.#need = true;
    });
    this.#ro.observe(cv.parentElement);
    this.refresh();
    document.fonts?.load('600 16px Jost').then(() => this.#need = true, () => {});
    const loop = () => { this.#raf = requestAnimationFrame(loop); this.#frame(cv); };
    loop();
  }
  _onClose() { this.#stop(); }
  #stop() { cancelAnimationFrame(this.#raf); this.#ro?.disconnect(); }

  #frame(cv) {
    const S = this.view;
    if (this.#goal) {
      let done = true;
      for (const k in this.#goal) { const v = this.#goal[k] - S[k]; if (Math.abs(v) > .15) { S[k] += v * .12; done = false; } else S[k] = this.#goal[k]; }
      if (done) this.#goal = null; this.#need = true;
    }
    if (S.spin && !this.#goal) { S.az = (S.az + .045) % 360; this.#need = true; }
    if (!this.#W || !(this.#need || this.#settle > 0)) return;
    this.#settle = this.#need ? 40 : this.#settle - 1; this.#need = false;
    const g = cv.getContext("2d"); g.clearRect(0, 0, this.#W, this.#H);
    this.#last = paint(g, this.#W, this.#H, S, this.#mem, this.list);
  }
  #toggles() { for (const b of this.element.querySelectorAll("[data-t]")) b.setAttribute("aria-pressed", !!this.view[b.dataset.t]); this.#need = true; }

  /** Rebuild the star list after a setting changes. */
  refresh() {
    this.list = stars();
    if (!this.element) return;
    this.view.sel = this.star(this.view.sel).n; this.view.from = this.star(this.view.from).n;
    const opt = l => this.list.filter(s => !!s.lore === l).map(s => `<option value="${esc(s.n)}">${esc(s.n)}${l && s.p && !s.p.startsWith(s.n) ? ` (${esc(s.p)})` : ""}${s.hidden ? " [hidden]" : ""}</option>`).join("");
    for (const k of ["sel", "from"]) this.$(k).innerHTML = `<optgroup label="Campaign sites">${opt(true)}</optgroup><optgroup label="Major stars">${opt(false)}</optgroup>`;
    this.$("f").value = this.view.f;
    this.#new = false; this.#toggles(); this.info(); this.fill();
  }
  pick(n) {
    const S = this.view, s = this.star(n); S.sel = s.n; this.#new = false;
    if (!s.lore) S.major = true;
    if (s.d > S.V) this.#goal = { V: Math.max(104, s.d * 1.05) };
    this.#toggles(); this.info(); this.fill();
  }

  route() {
    const S = this.view, a = this.star(S.from), b = this.star(S.sel);
    const d = a.n === "Sol" ? b.d : b.n === "Sol" ? a.d : dist(a, b);
    return { a, b, d, lat: Math.hypot(a.x - b.x, a.y - b.y), dz: b.z - a.z, f: S.f, n: days(d, S.f) };
  }
  info() {
    const { a, b, d, lat, dz, n } = this.route(), flat = Math.hypot(b.x, b.y);
    const place = b.p && !b.p.startsWith(b.n) ? b.p : "";
    this.$("name").textContent = b.n;
    this.$("kind").textContent = [place, b.k].filter(Boolean).join(", ") + (b.hidden ? " (hidden from players)" : "");
    this.$("note").textContent = b.o ?? ""; this.$("type").textContent = b.t ? `${b.t}.` : "";
    const rows = [["Distance", `${d.toFixed(1)} ly`], ["Travel time", duration(n)], ["Lateral", `${lat.toFixed(1)} ly`],
      ["Height difference", `${Math.abs(dz).toFixed(1)} ly`], ["180-day food loads", (n / 180).toFixed(1)], ["Galactic plane", height(b.z)],
      ["Bearing from Sol", flat < .1 ? "None" : `${Math.round((Math.atan2(b.y, b.x) / rad + 360) % 360)}°`]];
    this.$("facts").innerHTML = rows.map(([x, y]) => `<div><dt>${x}</dt><dd>${esc(y)}</dd></div>`).join("");
    this.$("sel").value = b.n; this.$("from").value = a.n; this.#need = true;
  }

  async post() {
    const { a, b, d, lat, dz, f } = this.route();
    if (a.n === b.n) return ui.notifications.warn("Pick two different places to plot a route.");
    const name = s => esc(s.n) + (s.p && !s.p.startsWith(s.n) ? ` <em>(${esc(s.p)})</em>` : "");
    const row = (x, y, on) => `<tr${on ? ' class="on"' : ""}><td>${x}</td><td>${y}</td></tr>`;
    const content = `<div class="nsm-card"><h3>${name(a)} to ${name(b)}</h3><table>
${row("Distance", `${d.toFixed(1)} ly`)}${row("Lateral", `${lat.toFixed(1)} ly`)}${row("Height difference", `${Math.abs(dz).toFixed(1)} ly`)}
${[...new Set([2, 3, 4, 5, f])].sort((x, y) => x - y).map(x => row(`F${x} (${speed(x).toLocaleString()}c)`, duration(days(d, x)), x === f)).join("")}</table></div>`;
    const data = { content, speaker: ChatMessage.getSpeaker() };
    if (setting("whisper") || a.hidden || b.hidden) data.whisper = game.users.filter(u => u.isGM).map(u => u.id);
    return ChatMessage.create(data);
  }
  share() {
    const { az, el, V, sel, from, f, major, drop } = this.view;
    if (this.star(sel).hidden || this.star(from).hidden) return ui.notifications.warn("That star is hidden from players. Make it visible first.");
    game.socket.emit(`module.${ID}`, { az, el, V, sel, from, f, major, drop });
    ui.notifications.info("Star map shown to players.");
  }

  // GM editor
  e(k) { return this.element.querySelector(`[data-e="${k}"]`); }
  fill() {
    if (!game.user.isGM) return;
    const s = this.star(this.view.sel), edits = setting("edits") ?? {}, own = !!edits[s.n]?.custom;
    this.e("shown").checked = !s.hidden;
    for (const k of ["n", "p", "k", "o"]) this.e(k).value = s[k] ?? "";
    this.e("b").value = Math.round(((Math.atan2(s.y, s.x) / rad + 360) % 360) * 10) / 10;
    this.e("lat").value = Math.round(Math.hypot(s.x, s.y) * 100) / 100; this.e("z").value = s.z;
    this.e("c").value = s.ck ?? "yellow";
    this.e("n").disabled = true;
    for (const p of this.element.querySelectorAll(".pos")) p.hidden = !own;
    const r = this.element.querySelector('[data-a="reset"]');
    r.textContent = own ? "Delete" : "Reset"; r.hidden = !edits[s.n];
  }
  blank() {
    this.#new = true; this.e("n").disabled = false; this.e("shown").checked = false;
    for (const k of ["n", "p", "k", "o", "b", "lat", "z"]) this.e(k).value = "";
    for (const p of this.element.querySelectorAll(".pos")) p.hidden = false;
    this.element.querySelector('[data-a="reset"]').hidden = true; this.e("n").focus();
  }
  async save() {
    const n = this.#new ? this.e("n").value.trim() : this.view.sel, edits = foundry.utils.deepClone(setting("edits") ?? {});
    if (!n) return ui.notifications.warn("Give the star a name.");
    if (this.#new && this.list.some(s => s.n.toLowerCase() === n.toLowerCase())) return ui.notifications.warn(`${n} is already on the map.`);
    const v = Object.fromEntries(["p", "k", "o"].map(k => [k, this.e(k).value.trim()]));
    const own = this.#new || edits[n]?.custom;
    if (own) {
      const [b, lat, z] = ["b", "lat", "z"].map(k => this.e(k).value === "" ? NaN : Number(this.e(k).value));
      if (![b, lat, z].every(Number.isFinite) || lat < 0) return ui.notifications.warn("Fill in bearing, lateral and height as numbers.");
      const ck = this.e("c").value, [t, c, l] = COLOURS[ck];
      Object.assign(v, { custom: true, lore: 1, ck, t, c, l, x: lat * Math.cos(b * rad), y: lat * Math.sin(b * rad), z, d: Math.hypot(lat, z) });
    } else if (v.p || edits[n]) v.lore = STARS.find(s => s.n === n).lore || (v.p ? 1 : 0);
    const base = STARS.find(s => s.n === n);
    if (own || ["p", "k", "o"].some(k => v[k] !== (base[k] ?? ""))) edits[n] = v; else delete edits[n];
    const shown = { ...(setting("visibility") ?? {}), [n]: this.e("shown").checked };
    this.view.sel = n;
    await game.settings.set(ID, "visibility", shown);
    await game.settings.set(ID, "edits", edits);
    this.view.sel = n; this.refresh(); this.pick(n);
    ui.notifications.info(`${n} saved.`);
  }
  async reset() {
    const n = this.view.sel, edits = foundry.utils.deepClone(setting("edits") ?? {}), shown = { ...(setting("visibility") ?? {}) };
    if (edits[n]?.custom) {
      const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Delete star" }, content: `<p>Delete ${esc(n)} from the map?</p>` });
      if (!ok) return;
      delete shown[n];
    }
    delete edits[n];
    await game.settings.set(ID, "visibility", shown);
    await game.settings.set(ID, "edits", edits);
    this.refresh();
  }
}
