import { StarMap, ID } from "./app.mjs";

const refresh = () => {
  const app = foundry.applications.instances.get(ID);
  if (app?.rendered) app.refresh();
};

Hooks.once("init", () => {
  game.settings.register(ID, "edits", { scope: "world", config: false, type: Object, default: {}, onChange: refresh });
  game.settings.register(ID, "visibility", { scope: "world", config: false, type: Object, default: {}, onChange: refresh });
  game.settings.register(ID, "whisper", {
    name: "Whisper routes to the GM", hint: "When on, routes posted from the star map go only to the GM. Routes involving hidden stars are always whispered.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.keybindings.register(ID, "toggle", {
    name: "Open or close the star map", editable: [{ key: "KeyM", modifiers: ["Shift"] }],
    onDown: () => { StarMap.toggle(); return true; }
  });
});

Hooks.once("ready", () => {
  const mod = game.modules.get(ID);
  mod.api = { open: v => StarMap.show(v), toggle: () => StarMap.toggle() };
  game.socket.on(`module.${ID}`, (view, userId) => {
    if (userId && !game.users.get(userId)?.isGM) return;
    StarMap.show(view);
  });
});

Hooks.on("getSceneControlButtons", controls => {
  const group = controls.tokens;
  if (!group?.tools) return;
  group.tools.nsmdStarMap = {
    name: "nsmdStarMap", title: "Star Map", icon: "fa-solid fa-star", order: Object.keys(group.tools).length,
    button: true, visible: true, onChange: () => StarMap.toggle()
  };
});

Hooks.on("chatMessage", (_log, message) => {
  if (String(message).replace(/<[^>]*>/g, "").trim().toLowerCase() !== "/starmap") return;
  StarMap.show();
  return false;
});
