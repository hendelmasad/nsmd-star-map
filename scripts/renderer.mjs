// Draws the 3D star map on a 2D canvas. No Foundry code in here.
export const rad=Math.PI/180;
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function camera(o,w,h){
  const a=o.az*rad,e=o.el*rad,ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e),k=Math.min(w,h*1.12)*.445/o.V,D=o.V*4;
  return p=>{const r=-p.x*sa+p.y*ca,d=p.x*ce*ca+p.y*ce*sa+p.z*se,u=-p.x*se*ca-p.y*se*sa+p.z*ce;
    if(d>D*.8)return null;const f=D/(D-d);return{x:w/2+r*k*f,y:(o.cy||h*.52)-u*k*f,d,f,k:k*f}};
}
// Paints one view. mem keeps label positions between frames so that they glide.
export function paint(g,w,h,o,mem,STARS){
  const by=n=>STARS.find(s=>s.n===n);
  const P=camera(o,w,h),font=(z,b)=>`${b||400} ${z}px Jost,Futura,"Century Gothic",sans-serif`;
  const far=o.V*1.3,c0=P({x:0,y:0,z:0}),boxes=[...(o.keep||[])];
  g.lineCap='round';
  // GFC bubble
  const Rb=30*c0.k*1.01,gr=g.createRadialGradient(c0.x-Rb*.3,c0.y-Rb*.35,Rb*.1,c0.x,c0.y,Rb);
  gr.addColorStop(0,'rgba(255,190,205,.05)');gr.addColorStop(.8,'rgba(255,170,195,.10)');gr.addColorStop(1,'rgba(255,180,200,.22)');
  g.fillStyle=gr;g.beginPath();g.arc(c0.x,c0.y,Rb,0,7);g.fill();
  if(o.V>60){g.strokeStyle='rgba(246,238,244,.16)';g.lineWidth=1;g.beginPath();g.arc(c0.x,c0.y,100*c0.k*1.03,0,7);g.stroke()}
  // galactic plane
  const ring=(R,al,wd)=>{g.strokeStyle=`rgba(226,196,226,${al})`;g.lineWidth=wd;g.beginPath();for(let i=0;i<=96;i++){const q=P({x:R*Math.cos(i*Math.PI/48),y:R*Math.sin(i*Math.PI/48),z:0});q&&(i?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y))}g.stroke()};
  const rings=o.V>60?[30,60,100]:[10,20,30],E=o.V>60?100:30;
  g.fillStyle='rgba(190,140,200,.055)';g.beginPath();for(let i=0;i<96;i++){const q=P({x:E*Math.cos(i*Math.PI/48),y:E*Math.sin(i*Math.PI/48),z:0});g.lineTo(q.x,q.y)}g.fill();
  rings.forEach(R=>ring(R,R===30?.75:.34,R===30?1.6:1));
  g.strokeStyle='rgba(226,196,226,.2)';g.lineWidth=1;
  for(const[x,y]of[[1,0],[0,1]]){const a=P({x:-E*x,y:-E*y,z:0}),b=P({x:E*x,y:E*y,z:0});g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()}
  const list=STARS.filter(s=>(s.lore||o.major||s.n===o.sel)&&s.d<=far).map(s=>({s,q:P(s)})).filter(e=>e.q).sort((a,b)=>a.q.d-b.q.d);
  const shade=q=>Math.max(.45,Math.min(1,.78+q.d/o.V*.34));
  if(o.drop)for(const{s,q}of list){if(Math.abs(s.z)<.3)continue;const b=P({x:s.x,y:s.y,z:0});if(!b)continue;
    g.globalAlpha=shade(q)*(s.n===o.sel?1:s.lore?.62:.34);g.strokeStyle=s.n===o.sel?'#ff7d6b':s.c;g.lineWidth=s.n===o.sel?2:1.1;
    g.setLineDash(s.z<0?[3,5]:[]);g.beginPath();g.moveTo(q.x,q.y);g.lineTo(b.x,b.y);g.stroke();g.setLineDash([]);
    g.fillStyle=g.strokeStyle;g.beginPath();g.ellipse(b.x,b.y,3,1+2*Math.abs(Math.sin(o.el*rad)),0,0,7);g.fill()}
  // measured route
  const A=by(o.from),B=by(o.sel);
  if(A&&B&&A!==B){const a=P(A),b=P(B);if(a&&b){g.globalAlpha=.95;g.strokeStyle='#ff7d6b';g.lineWidth=2;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()}}
  for(const e of list){const{s,q}=e;e.r=!s.l?3.4:Math.min(11,(2.6+2.1*Math.log10(1+s.l*3)))*Math.sqrt(q.f)*(o.V<60?1.25:1);
    g.globalAlpha=shade(q);
    if(s.l){const R=e.r*4.2,G=g.createRadialGradient(q.x,q.y,0,q.x,q.y,R);G.addColorStop(0,s.c+'cc');G.addColorStop(.3,s.c+'44');G.addColorStop(1,s.c+'00');g.fillStyle=G;g.beginPath();g.arc(q.x,q.y,R,0,7);g.fill();
      g.fillStyle=s.c;g.beginPath();g.arc(q.x,q.y,e.r,0,7);g.fill();g.fillStyle='rgba(255,255,255,.75)';g.beginPath();g.arc(q.x,q.y,e.r*.5,0,7);g.fill()}
    else{g.fillStyle=s.c;g.save();g.translate(q.x,q.y);g.rotate(Math.PI/4);g.fillRect(-e.r,-e.r,e.r*2,e.r*2);g.restore()}
    if(s.n===o.sel){g.globalAlpha=1;g.strokeStyle='#ff7d6b';g.lineWidth=2;g.beginPath();g.arc(q.x,q.y,e.r+6,0,7);g.stroke()}
    boxes.push([q.x-e.r-2,q.y-e.r-2,q.x+e.r+2,q.y+e.r+2])}
  g.globalAlpha=1;
  // labels: selected first, then sites, then major stars; each takes the nearest free spot
  const hit=(b,n)=>{let c=0;for(const k of boxes)if(b[0]<k[2]&&b[2]>k[0]&&b[1]<k[3]&&b[3]>k[1])c++;return c+(b[0]<4||b[2]>w-4||b[1]<4||b[3]>h-4?9:0)};
  const pri=e=>e.s.n===o.sel?0:e.s.n==='Sol'?1:e.s.lore?2:3,crowd=o.V>60&&w<620,near=o.V>60&&(o.hideNear||Math.min(w,h)<560);
  const lab=list.filter(e=>e.q.x>0&&e.q.x<w&&e.q.y>0&&e.q.y<h&&!(near&&e.s.d<13&&e.s.d&&e.s.n!==o.sel)&&!(crowd&&!e.s.lore&&e.s.d<30)).sort((a,b)=>pri(a)-pri(b)||b.s.d-a.s.d);
  for(const e of lab){const{s,q}=e,two=s.lore&&s.p&&!s.p.startsWith(s.n)&&(o.names||w>=620),z1=s.lore?15.5:14;
    g.font=font(z1,s.lore?600:400);let tw=g.measureText(s.n).width;if(two){g.font=font(13.5);tw=Math.max(tw,g.measureText(s.p).width)}
    const th=two?33:18,m=mem[s.n]||(mem[s.n]={});
    const at=(an,ds)=>{const X=Math.cos(an),Y=Math.sin(an),cx=q.x+X*(e.r+ds+tw/2*Math.min(1,Math.abs(X)*1.5)),cy=q.y+Y*(e.r+ds+th/2);const xx=Math.abs(X)<.3?cx:q.x+Math.sign(X)*(e.r+ds*Math.max(.45,Math.abs(X))+tw/2);return[xx-tw/2-2,cy-th/2,xx+tw/2+2,cy+th/2]};
    let best=null;
    if(m.c&&!hit(at(...m.c)))best=m.c;
    else{const out=Math.atan2(q.y-c0.y,q.x-c0.x);
      search:for(const ds of s.lore?[7,18,34,54,78,104,132]:[6,16,30])for(let i=0;i<16;i++){const an=(ds<10?(q.x>=c0.x?0:Math.PI):out)+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/8;if(!hit(at(an,ds))){best=[an,ds];break search}}}
    if(!best){if(!s.lore&&s.n!==o.sel){m.c=null;m.x=null;continue}best=m.c||[0,7]}
    m.c=best;const b=at(...best),tx=(b[0]+b[2])/2-q.x,ty=(b[1]+b[3])/2-q.y;
    if(m.x==null||o.snap){m.x=tx;m.y=ty}else{m.x+=(tx-m.x)*.16;m.y+=(ty-m.y)*.16}
    boxes.push(b);const X=q.x+m.x,Y=q.y+m.y;
    g.globalAlpha=Math.max(.72,shade(q));
    if(best[1]>12){const ex=Math.max(X-tw/2-3,Math.min(X+tw/2+3,q.x)),ey=Math.max(Y-th/2,Math.min(Y+th/2,q.y));g.strokeStyle='rgba(246,238,244,.45)';g.lineWidth=1;g.beginPath();g.moveTo(q.x,q.y);g.lineTo(ex,ey);g.stroke()}
    g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.strokeStyle='#1a0f22';g.lineWidth=4;
    const T=(t,y,f,c)=>{g.font=f;g.strokeText(t,X,y);g.fillStyle=c;g.fillText(t,X,y)};
    T(s.n,two?Y-8:Y,font(z1,s.lore?600:400),s.n===o.sel?'#ff9a8b':s.lore?'#fff8fb':'#c3b0c8');
    if(two)T(s.p,Y+9,font(13.5),'#dcc9df')}
  // plane lettering goes in last, where there is room
  g.globalAlpha=1;g.textAlign='center';g.textBaseline='middle';
  const word=(t,p,c)=>{const q=P(p);if(!q)return;g.font=font(14,500);const tw=g.measureText(t).width/2+3,X=Math.max(tw+6,Math.min(w-tw-6,q.x)),b=[X-tw,q.y-9,X+tw,q.y+9];if(hit(b))return false;boxes.push(b);g.strokeStyle='#1a0f22';g.lineWidth=4;g.strokeText(t,X,q.y);g.fillStyle=c;g.fillText(t,X,q.y);return true};
  const F=E*1.07;[['Coreward',F,0],['Rimward',-F,0],['Spinward',0,F],['Anti-spinward',0,-F]].forEach(([t,x,y])=>word(t,{x,y,z:0},'#d3a9d6'));
  for(const R of rings)for(const a of[45,135,225,315,20,70,110,160,200,250,290,340])if(word(R===30?'30 ly, GFC bubble':R+' ly',{x:R*Math.cos(a*rad),y:R*Math.sin(a*rad),z:0},R===30?'#ffc3cf':'#b79bbd'))break;
  return list;
}
