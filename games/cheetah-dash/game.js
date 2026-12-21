"use strict";
/* CHEETAH DASH — a Heavy Barrel-style top-down jungle run.
   Scrolling savanna, fleeing prey, charging predators, golden running shoes. */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const $ = id => document.getElementById(id);
const clamp = (v,a,b) => v<a?a:v>b?b:v;
const lerp = (a,b,t) => a+(b-a)*t;
const rand = (a=1,b) => b===undefined ? Math.random()*a : a+Math.random()*(b-a);
const dist = (x1,y1,x2,y2) => Math.hypot(x2-x1, y2-y1);
const TAU = Math.PI*2;
let W=0, H=0, DPR=1;
function resize(){
  DPR = Math.min(window.devicePixelRatio||1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W*DPR); canvas.height = Math.round(H*DPR);
  ctx.setTransform(DPR,0,0,DPR,0,0);
}
window.addEventListener("resize", resize); resize();

/* ---------- audio (all synthesized) ---------- */
let AC=null, muted=false;
function audio(){ if(!AC){ try{ AC=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} }
  if(AC && AC.state==="suspended") AC.resume(); return AC; }
function tone(f,dur,type="sine",vol=.18,slide=0,delay=0){
  if(muted||!audio()) return;
  const t=AC.currentTime+delay, o=AC.createOscillator(), g=AC.createGain();
  o.type=type; o.frequency.setValueAtTime(f,t);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide), t+dur);
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t+dur+.02);
}
const sCatch  = n => { tone(660,.09,"triangle",.2); tone(880,.1,"triangle",.2,0,.06); if(n>1) tone(1320,.12,"triangle",.16,0,.12); };
const sPounce = () => tone(300,.16,"sawtooth",.12,-220);
const sShoe   = () => { [523,659,784,1046].forEach((f,i)=>tone(f,.12,"square",.1,0,i*.06)); };
const sHit    = () => { tone(140,.25,"sawtooth",.3,-90); tone(70,.3,"square",.2,-30,.02); };
const sStumble= () => tone(200,.12,"square",.12,-120);
const sRoar   = () => { tone(90,.5,"sawtooth",.22,60); tone(65,.5,"sawtooth",.18,40,.05); };
const sStart  = () => { [392,523,659].forEach((f,i)=>tone(f,.14,"triangle",.2,0,i*.09)); };
/* ---------- input ---------- */
const keys = new Set();
let joy = {active:false, id:null, sx:0, sy:0, dx:0, dy:0};
let pounceQueued = false;
if(matchMedia("(pointer:coarse)").matches) document.body.classList.add("touch");
window.addEventListener("keydown", e=>{
  if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key)) e.preventDefault();
  audio();
  if(e.key==="Enter" && G.state!=="play" && !e.repeat) startGame();
  else if(e.key===" "){ if(G.state!=="play" && !e.repeat) startGame(); else if(G.state==="play") pounceQueued=true; }
  if(e.key==="p"||e.key==="P"||e.key==="Escape") togglePause();
  if(e.key==="m"||e.key==="M") muted=!muted;
  keys.add(e.key.toLowerCase());
});
window.addEventListener("keyup", e=> keys.delete(e.key.toLowerCase()));
canvas.addEventListener("pointerdown", e=>{
  audio();
  if(G.state!=="play"){ startGame(); return; }
  if(e.pointerType==="touch" || e.pointerType==="pen"){
    joy.active=true; joy.id=e.pointerId; joy.sx=e.clientX; joy.sy=e.clientY; joy.dx=0; joy.dy=0;
    const base=$("joy-base"); base.classList.add("on");
    base.style.left=(e.clientX-59)+"px"; base.style.top=(e.clientY-59)+"px"; base.style.bottom="auto";
  }
});
window.addEventListener("pointermove", e=>{
  if(!joy.active || e.pointerId!==joy.id) return;
  const dx=e.clientX-joy.sx, dy=e.clientY-joy.sy, m=Math.hypot(dx,dy), max=44;
  const c = m>max ? max/m : 1;
  joy.dx=dx*c/max; joy.dy=dy*c/max;
  $("joy-knob").style.transform=`translate(calc(-50% + ${dx*c}px), calc(-50% + ${dy*c}px))`;
});
const endJoy = e=>{ if(e.pointerId===joy.id){ joy.active=false; joy.dx=joy.dy=0;
  $("joy-base").classList.remove("on"); $("joy-knob").style.transform="translate(-50%,-50%)"; } };
window.addEventListener("pointerup", endJoy); window.addEventListener("pointercancel", endJoy);
$("pounce-btn").addEventListener("pointerdown", e=>{ e.stopPropagation(); audio(); pounceQueued=true; });
function inputVector(){
  let x=0, y=0;
  if(keys.has("arrowleft")||keys.has("a")) x-=1;
  if(keys.has("arrowright")||keys.has("d")) x+=1;
  if(keys.has("arrowup")||keys.has("w")) y-=1;
  if(keys.has("arrowdown")||keys.has("s")) y+=1;
  if(joy.active && (joy.dx||joy.dy)){ x=joy.dx; y=joy.dy; }
  const m=Math.hypot(x,y); if(m>1){ x/=m; y/=m; }
  return {x,y,m:Math.min(1,m)};
}
/* ---------- game state ---------- */
const G = {
  state:"attract", paused:false, time:0, scroll:0, scrollSpeed:210,
  score:0, hi:+(localStorage.getItem("cheetah-dash-hiscore")||0),
  distance:0, level:1, preyCaught:0, combo:0, comboTimer:0,
  lives:3, boost:0, shake:0, banner:"", bannerT:0,
  prey:[], preds:[], rocks:[], shoes:[], decor:[], parts:[], popups:[],
  spawnPrey:.5, spawnPred:2.5, spawnRock:1.2, spawnShoe:6, spawnDecor:0, attractT:0
};
const player = { x:0, y:0, vx:0, vy:0, angle:-Math.PI/2, phase:0, speed:0,
  pounceT:0, pounceCD:0, pounceDx:0, pounceDy:-1, invuln:0, stumble:0 };
function resetPlayer(){ player.x=W/2; player.y=H*0.68; player.vx=player.vy=0;
  player.angle=-Math.PI/2; player.pounceT=0; player.pounceCD=0; player.invuln=0; player.stumble=0; }
function startGame(){
  audio(); sStart();
  Object.assign(G,{state:"play",paused:false,score:0,distance:0,level:1,preyCaught:0,
    combo:0,comboTimer:0,lives:3,boost:0,shake:0,scrollSpeed:210,
    prey:[],preds:[],rocks:[],shoes:[],parts:[],popups:[],
    spawnPrey:.4,spawnPred:2.2,spawnRock:1,spawnShoe:5,spawnDecor:0});
  G.banner="CATCH THE ANTELOPE!"; G.bannerT=2.2; resetPlayer();
}
function togglePause(){ if(G.state==="play") G.paused=!G.paused; }
function gameOver(){
  G.state="over";
  if(G.score>G.hi){ G.hi=G.score; localStorage.setItem("cheetah-dash-hiscore", G.hi); }
}
function addPopup(x,y,text,color="#fff"){ G.popups.push({x,y,text,color,t:1}); }
function burst(x,y,color,n=12,spd=160){
  for(let i=0;i<n;i++){ const a=rand(TAU), s=rand(spd*.3,spd);
    G.parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:rand(.35,.7),max:.7,color,size:rand(2,5)}); }
}
/* ---------- spawning ---------- */
const PREY_TYPES = [
  {kind:"antelope", score:100, r:20, flee:300, color:"#c98a4b"},
  {kind:"zebra",    score:150, r:21, flee:360, color:"#e8e2d2"},
  {kind:"warthog",  score:120, r:18, flee:320, color:"#9a7a5c"},
  {kind:"springhare",score:80, r:13, flee:430, color:"#cbb89a"}
];
function spawnPrey(){
  const t = PREY_TYPES[Math.random()<.55?0:(Math.random()*PREY_TYPES.length|0)];
  G.prey.push({x:rand(40,W-40), y:-50, kind:t.kind, score:t.score, r:t.r, flee:t.flee,
    vx:rand(-30,30), phase:rand(TAU), wig:rand(1,3), hit:false});
}
function spawnPred(){
  const lion = Math.random()<.38;
  if(lion){ G.preds.push({kind:"lion", x:Math.random()<.5?20:W-20, y:H*.35, state:"stalk",
    t:rand(1,1.6), angle:0, vx:0, vy:0, r:26, phase:0}); sRoar(); }
  else { const side=Math.random()<.5;
    G.preds.push({kind:"hyena", x: side?20:W-20, y:rand(H*.2,H*.9), state:"chase",
      t:0, angle:0, vx:0, vy:0, r:19, phase:rand(TAU)}); }
}
function spawnRock(){
  const k = ["rock","log","bush"][Math.random()*3|0];
  G.rocks.push({kind:k, x:rand(46,W-46), y:-50, r:k==="log"?26:k==="rock"?22:20, phase:rand(TAU)});
}
function spawnShoe(){ G.shoes.push({x:rand(60,W-60), y:-40, phase:rand(TAU)}); }
function spawnDecor(){
  const roll=Math.random();
  if(roll<.42) G.decor.push({kind:"grass", x:rand(10,W-10), y:-20, phase:rand(TAU), s:rand(.7,1.3)});
  else if(roll<.68) G.decor.push({kind:"flower", x:rand(10,W-10), y:-20, phase:rand(TAU), s:rand(.8,1.2)});
  else if(roll<.88) G.decor.push({kind:"bush", x:rand(40,W-40), y:-40, phase:rand(TAU), s:rand(.8,1.3)});
  else G.decor.push({kind:"tree", x:rand(60,W-60), y:-90, phase:rand(TAU), s:rand(.9,1.4)});
}
/* ---------- updates ---------- */
function updatePlayer(dt){
  player.pounceCD=Math.max(0,player.pounceCD-dt);
  player.invuln=Math.max(0,player.invuln-dt);
  player.stumble=Math.max(0,player.stumble-dt);
  const boosting = G.boost>0;
  if(pounceQueued){ pounceQueued=false;
    if(player.pounceCD<=0 && player.pounceT<=0){
      const iv=inputVector();
      if(iv.m>.2){ player.pounceDx=iv.x/iv.m; player.pounceDy=iv.y/iv.m; }
      else { player.pounceDx=Math.cos(player.angle); player.pounceDy=Math.sin(player.angle); }
      player.pounceT=.22; player.pounceCD=.75;
      player.angle=Math.atan2(player.pounceDy, player.pounceDx); sPounce();
    }
  }
  let tvx=0, tvy=0;
  if(player.pounceT>0){
    player.pounceT-=dt; tvx=player.pounceDx*640; tvy=player.pounceDy*640;
    if(Math.random()<.6) burst(player.x,player.y+14,"rgba(255,240,200,.9)",1,60);
  } else {
    const iv=inputVector();
    const spd=(boosting?390:265)*(player.stumble>0?.45:1);
    tvx=iv.x*spd; tvy=iv.y*spd;
    if(iv.m>.2) player.angle=Math.atan2(iv.y,iv.x);
  }
  const k = 1-Math.exp(-dt*14);
  player.vx += (tvx-player.vx)*k; player.vy += (tvy-player.vy)*k;
  player.x = clamp(player.x+player.vx*dt, 30, W-30);
  player.y = clamp(player.y+player.vy*dt, H*.16, H-46);
  player.speed = Math.hypot(player.vx,player.vy);
  player.phase += dt*(6+player.speed*.045);
  if(player.speed>90 && Math.random()<dt*22)
    G.parts.push({x:player.x+rand(-8,8), y:player.y+16, vx:rand(-20,20), vy:rand(60,130),
      t:rand(.3,.55), max:.55, color:boosting?"#ffd94d":"rgba(210,180,120,.8)", size:rand(2,4.5)});
}
function updatePrey(dt){
  for(let i=G.prey.length-1;i>=0;i--){ const p=G.prey[i]; p.phase+=dt*11;
    const d=dist(p.x,p.y,player.x,player.y);
    if(d<190){ const away=Math.atan2(p.y-player.y, p.x-player.x);
      p.vx = lerp(p.vx, Math.cos(away)*p.flee*.55 + Math.sin(G.time*3+p.phase)*40, dt*5); }
    else p.vx = lerp(p.vx, Math.sin(G.time*p.wig+p.phase)*26, dt*2);
    p.x += p.vx*dt; p.y += (G.scrollSpeed - p.flee*.72)*dt;
    p.x=clamp(p.x,26,W-26);
    if(p.y<-70 || p.y>H+70){ G.prey.splice(i,1); continue; }
    const catchR = p.r + (player.pounceT>0?30:22);
    if(d<catchR && !p.hit){
      p.hit=true; G.prey.splice(i,1);
      G.combo = (G.comboTimer>0)? G.combo+1 : 1; G.comboTimer=3;
      const mult = G.boost>0?2:1;
      const gain = Math.round(p.score*mult*(G.combo>2?1.5:1));
      G.score+=gain; G.preyCaught++;
      addPopup(p.x,p.y-18, `+${gain}${G.combo>1?`  x${G.combo} COMBO`:""}`, G.boost>0?"#ffd94d":"#b6ff7a");
      burst(p.x,p.y, p.kind==="zebra"?"#fff":"#ffe98a", 14, 190);
      sCatch(G.combo); continue;
    }
  }
}
function updatePreds(dt){
  for(let i=G.preds.length-1;i>=0;i--){ const q=G.preds[i]; q.phase+=dt*9;
    if(q.kind==="hyena"){
      const a=Math.atan2(player.y-q.y, player.x-q.x), spd=185+G.level*9;
      q.vx=lerp(q.vx,Math.cos(a)*spd,dt*3); q.vy=lerp(q.vy,Math.sin(a)*spd,dt*3);
      q.x+=q.vx*dt; q.y+=q.vy*dt; q.angle=Math.atan2(q.vy,q.vx);
    } else { // lion: stalk (drift toward player slowly), then a telegraphed charge
      if(q.state==="stalk"){ q.t-=dt;
        const a=Math.atan2(player.y-q.y, player.x-q.x);
        q.x+=Math.cos(a)*55*dt; q.y+=Math.sin(a)*55*dt + G.scrollSpeed*.35*dt;
        q.angle=a;
        if(q.t<=0){ q.state="aim"; q.t=.7; q.aimA=a; }
      } else if(q.state==="aim"){ q.t-=dt; q.angle=q.aimA;
        if(q.t<=0){ q.state="charge"; q.t=.55; sRoar(); }
      } else { q.x+=Math.cos(q.aimA)*520*dt; q.y+=Math.sin(q.aimA)*520*dt; q.t-=dt;
        if(q.t<=0){ q.state="stalk"; q.t=rand(1.2,2); } }
      q.x=clamp(q.x,30,W-30);
    }
    if(q.y>H+90 || q.y<-90){ G.preds.splice(i,1); continue; }
    if(dist(q.x,q.y,player.x,player.y) < q.r+20 && player.invuln<=0){
      if(G.boost>0){ // shoes shoo the predator away
        q.x += q.x<player.x?-90:90; q.y += 70; player.invuln=.4;
        G.score+=150; addPopup(q.x,q.y-20,"SHOE-SHOOED! +150","#ffd94d");
        burst(q.x,q.y,"#ffd94d",12,180);
      } else {
        G.lives--; G.shake=16; G.combo=0; player.invuln=1.6; player.stumble=.5;
        const a=Math.atan2(player.y-q.y, player.x-q.x);
        player.x=clamp(player.x+Math.cos(a)*54,30,W-30); player.y=clamp(player.y+Math.sin(a)*54,H*.16,H-46);
        burst(player.x,player.y,"#ff6b5e",18,220); sHit();
        addPopup(player.x,player.y-30, G.lives>0?"OUCH!":"CAUGHT!", "#ff8a7a");
        if(G.lives<=0){ gameOver(); return; }
      }
    }
  }
}
function updateWorld(dt){
  G.scroll += G.scrollSpeed*dt;
  G.distance += G.scrollSpeed*dt/50;
  const newLevel = 1 + Math.floor(G.distance/400);
  if(newLevel>G.level){ G.level=newLevel; G.scrollSpeed=Math.min(430, 210+(newLevel-1)*34);
    G.banner = newLevel===2 ? "THE JUNGLE THICKENS!" : `LEVEL ${newLevel} — THE PACK IS CLOSING IN!`;
    G.bannerT=2.4; sRoar(); }
  if(G.boost>0) G.boost=Math.max(0,G.boost-dt);
  if(G.comboTimer>0){ G.comboTimer-=dt; if(G.comboTimer<=0) G.combo=0; }
  if(G.bannerT>0) G.bannerT-=dt;
  G.shake=Math.max(0,G.shake-dt*30);
  G.spawnPrey-=dt; if(G.spawnPrey<=0){ spawnPrey(); G.spawnPrey=Math.max(.5, 1.15-G.level*.09)*rand(.7,1.3); }
  G.spawnPred-=dt; if(G.spawnPred<=0){ spawnPred(); G.spawnPred=Math.max(1.6, 3.6-G.level*.3)*rand(.8,1.3); }
  G.spawnRock-=dt; if(G.spawnRock<=0){ spawnRock(); G.spawnRock=Math.max(.7, 1.4-G.level*.08)*rand(.7,1.3); }
  G.spawnShoe-=dt; if(G.spawnShoe<=0){ spawnShoe(); G.spawnShoe=rand(9,14); }
  G.spawnDecor-=dt; if(G.spawnDecor<=0){ spawnDecor(); G.spawnDecor=.14; }
  for(let i=G.rocks.length-1;i>=0;i--){ const r=G.rocks[i]; r.y+=G.scrollSpeed*dt;
    if(r.y>H+70){ G.rocks.splice(i,1); continue; }
    if(dist(r.x,r.y,player.x,player.y)<r.r+18 && player.stumble<=0 && player.pounceT<=0){
      player.stumble=.7; G.shake=8; G.combo=0; sStumble();
      addPopup(player.x,player.y-28,"STUMBLE!","#ffcf7a"); burst(r.x,r.y,"#c9b184",8,120);
    } }
  for(let i=G.shoes.length-1;i>=0;i--){ const s=G.shoes[i]; s.phase+=dt*4; s.y+=G.scrollSpeed*dt;
    if(s.y>H+60){ G.shoes.splice(i,1); continue; }
    if(dist(s.x,s.y,player.x,player.y)<44){ G.shoes.splice(i,1); G.boost=6;
      G.banner="RUNNING SHOES! TURBO!"; G.bannerT=2; sShoe();
      burst(s.x,s.y,"#ffd94d",22,240); addPopup(s.x,s.y-20,"TURBO x2!","#ffd94d"); } }
  for(let i=G.decor.length-1;i>=0;i--){ const d=G.decor[i]; d.y+=G.scrollSpeed*dt;
    if(d.y>H+110) G.decor.splice(i,1); }
  updatePlayer(dt); updatePrey(dt); updatePreds(dt);
  for(let i=G.parts.length-1;i>=0;i--){ const p=G.parts[i]; p.t-=dt;
    p.x+=p.vx*dt; p.y+=(p.vy+G.scrollSpeed*.4)*dt; if(p.t<=0) G.parts.splice(i,1); }
  for(let i=G.popups.length-1;i>=0;i--){ const p=G.popups[i]; p.t-=dt; p.y-=38*dt; if(p.t<=0) G.popups.splice(i,1); }
}
function updateAttract(dt){
  G.attractT+=dt; G.scrollSpeed=200; G.scroll+=G.scrollSpeed*dt;
  G.spawnDecor-=dt; if(G.spawnDecor<=0){ spawnDecor(); G.spawnDecor=.14; }
  G.spawnPrey-=dt; if(G.spawnPrey<=0){ spawnPrey(); G.spawnPrey=.8; }
  // demo cheetah: lazy sine weave, always running
  player.x = W/2 + Math.sin(G.attractT*.7)*Math.min(W*.32,240);
  player.y = H*.66 + Math.sin(G.attractT*1.3)*24;
  player.angle = -Math.PI/2 + Math.cos(G.attractT*.7)*.35;
  player.phase += dt*14; player.speed=200;
  for(let i=G.decor.length-1;i>=0;i--){ const d=G.decor[i]; d.y+=G.scrollSpeed*dt; if(d.y>H+110) G.decor.splice(i,1); }
  for(let i=G.prey.length-1;i>=0;i--){ const p=G.prey[i]; p.phase+=dt*11;
    p.y += (G.scrollSpeed-p.flee*.72)*dt; p.x += Math.sin(G.time*2+p.phase)*20*dt;
    if(p.y<-70||p.y>H+70) G.prey.splice(i,1); }
  for(let i=G.parts.length-1;i>=0;i--){ const p=G.parts[i]; p.t-=dt; p.x+=p.vx*dt; p.y+=(p.vy+G.scrollSpeed*.4)*dt; if(p.t<=0) G.parts.splice(i,1); }
  if(Math.random()<dt*16) G.parts.push({x:player.x+rand(-8,8), y:player.y+16, vx:rand(-15,15), vy:rand(50,110), t:.4, max:.4, color:"rgba(210,180,120,.8)", size:rand(2,4)});
}
function update(dt){
  if(G.state==="attract"){ updateAttract(dt); }
  else if(G.state==="play" && !G.paused){ G.scrollSpeed = G.boost>0 ? Math.min(520, (210+(G.level-1)*34)*1.45) : 210+(G.level-1)*34;
    updateWorld(dt); }
}
/* ---------- drawing ---------- */
function drawGround(){
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,"#7d9a3f"); g.addColorStop(.55,"#a89a55"); g.addColorStop(1,"#8f9448");
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  // drifting sun-dapple bands, keyed to scroll so they flow downward
  ctx.fillStyle="rgba(255,235,170,.10)";
  for(let i=-1;i<8;i++){ const y=((G.scroll*.35+i*H*.22)%(H*1.22))-H*.11;
    ctx.beginPath(); ctx.ellipse(W*(.25+.18*((i%3))), y, W*.34, 26, 0, 0, TAU); ctx.fill(); }
  ctx.strokeStyle="rgba(60,80,30,.16)"; ctx.lineWidth=2;
  for(let i=0;i<4;i++){ const y=((G.scroll*.5+i*H*.31)%(H*1.31))-H*.15;
    ctx.beginPath(); ctx.moveTo(0,y); ctx.bezierCurveTo(W*.3,y+14, W*.6,y-14, W,y+8); ctx.stroke(); }
  if(G.boost>0){ ctx.fillStyle="rgba(255,255,255,.05)";
    for(let i=0;i<10;i++){ const y=((G.time*1400+i*H/9)%(H+80))-40;
      ctx.fillRect(rand(0,W)*0+((i*173)%Math.max(1,W|0)), y, 2, 46); } }
}
function drawDecor(d){
  ctx.save(); ctx.translate(d.x,d.y); ctx.scale(d.s||1,d.s||1);
  if(d.kind==="grass"){ ctx.strokeStyle="#5f7f2e"; ctx.lineWidth=2;
    for(let i=-2;i<=2;i++){ ctx.beginPath(); ctx.moveTo(i*5,4);
      ctx.quadraticCurveTo(i*5+Math.sin(G.time*2+d.phase+i)*3, -7, i*6, -13); ctx.stroke(); } }
  else if(d.kind==="flower"){ ctx.fillStyle="#ff8fb3";
    for(let i=0;i<5;i++){ const a=i/5*TAU; ctx.beginPath(); ctx.arc(Math.cos(a)*5,Math.sin(a)*5,3.4,0,TAU); ctx.fill(); }
    ctx.fillStyle="#ffd94d"; ctx.beginPath(); ctx.arc(0,0,3,0,TAU); ctx.fill(); }
  else if(d.kind==="bush"){ ctx.fillStyle="rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(4,6,24,15,0,0,TAU); ctx.fill();
    ctx.fillStyle="#4e7a28"; ctx.beginPath(); ctx.arc(-10,0,13,0,TAU); ctx.arc(9,-4,15,0,TAU); ctx.arc(1,6,14,0,TAU); ctx.fill();
    ctx.fillStyle="#63943a"; ctx.beginPath(); ctx.arc(-6,-5,8,0,TAU); ctx.arc(8,-9,8,0,TAU); ctx.fill(); }
  else if(d.kind==="tree"){ ctx.fillStyle="rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(8,12,44,30,0,0,TAU); ctx.fill();
    ctx.fillStyle="#8a5a33"; ctx.beginPath(); ctx.arc(0,0,7,0,TAU); ctx.fill();
    ctx.fillStyle="#3d6b22"; ctx.beginPath(); ctx.arc(-22,-8,26,0,TAU); ctx.arc(22,-10,26,0,TAU); ctx.arc(0,-20,30,0,TAU); ctx.arc(0,10,28,0,TAU); ctx.fill();
    ctx.fillStyle="#528c31"; ctx.beginPath(); ctx.arc(-12,-14,15,0,TAU); ctx.arc(14,-16,14,0,TAU); ctx.arc(0,-26,15,0,TAU); ctx.fill();
    ctx.fillStyle="#6fa843"; ctx.beginPath(); ctx.arc(-8,-20,7,0,TAU); ctx.arc(10,-22,6,0,TAU); ctx.fill(); }
  ctx.restore();
}
function drawRock(r){
  ctx.save(); ctx.translate(r.x,r.y);
  if(r.kind==="rock"){ ctx.fillStyle="rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(4,6,24,14,0,0,TAU); ctx.fill();
    ctx.fillStyle="#8d8577"; ctx.beginPath(); ctx.moveTo(-22,10); ctx.lineTo(-14,-14); ctx.lineTo(4,-20); ctx.lineTo(22,-6); ctx.lineTo(16,12); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#b0a894"; ctx.beginPath(); ctx.moveTo(-14,-14); ctx.lineTo(4,-20); ctx.lineTo(10,-6); ctx.lineTo(-6,-4); ctx.closePath(); ctx.fill(); }
  else if(r.kind==="log"){ ctx.fillStyle="rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(3,8,30,12,0,0,TAU); ctx.fill();
    ctx.save(); ctx.rotate(.4); ctx.fillStyle="#7a4f28"; ctx.fillRect(-30,-10,60,20);
    ctx.fillStyle="#9c6c38"; ctx.fillRect(-30,-10,60,6);
    ctx.fillStyle="#c9a06a"; ctx.beginPath(); ctx.arc(30,0,10,0,TAU); ctx.fill(); ctx.restore(); }
  else { ctx.fillStyle="rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(3,5,22,13,0,0,TAU); ctx.fill();
    ctx.fillStyle="#6b4a26"; ctx.beginPath(); ctx.arc(0,0,19,0,TAU); ctx.fill();
    ctx.strokeStyle="#a33d2e"; ctx.lineWidth=2;
    for(let i=0;i<7;i++){ const a=i/7*TAU+r.phase; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(Math.cos(a)*17,Math.sin(a)*17); ctx.stroke(); } }
  ctx.restore();
}
function legPairs(phase, col, len=14){
  ctx.strokeStyle=col; ctx.lineWidth=4; ctx.lineCap="round";
  const offs=[[-11,-12,0],[-11,12,Math.PI],[11,-12,Math.PI],[11,12,0]];
  for(const [lx,ly,ph] of offs){ const sw=Math.sin(phase+ph)*len*.55;
    ctx.beginPath(); ctx.moveTo(lx,ly); ctx.lineTo(lx+sw*.4, ly+sw); ctx.stroke(); }
}
function drawCheetah(){
  if(player.invuln>0 && (G.time*14|0)%2===0 && G.state==="play") return; // blink
  ctx.save(); ctx.translate(player.x,player.y);
  ctx.fillStyle="rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(3,7,26,15,0,0,TAU); ctx.fill();
  if(G.boost>0){ ctx.fillStyle="rgba(255,217,77,.35)"; ctx.beginPath(); ctx.ellipse(0,4,34,22,0,0,TAU); ctx.fill(); }
  ctx.rotate(player.angle-Math.PI/2); // sprite faces +y locally, rotate to heading
  const stretch = player.pounceT>0 ? 1.18 : 1;
  ctx.scale(1, stretch);
  legPairs(player.phase, "#d9a45b", 15);
  ctx.fillStyle="#eec27a"; ctx.beginPath(); ctx.ellipse(0,0,15,24,0,0,TAU); ctx.fill();
  ctx.fillStyle="#1c1c1c"; // spots
  [[-8,-14],[7,-16],[-9,2],[8,4],[-6,14],[6,16],[0,-6],[0,8],[-4,-22],[5,-24]].forEach(([x,y])=>{ ctx.beginPath(); ctx.arc(x,y,2.2,0,TAU); ctx.fill(); });
  // tail, trailing behind (-y)
  ctx.strokeStyle="#d9a45b"; ctx.lineWidth=5; ctx.lineCap="round";
  ctx.beginPath(); ctx.moveTo(0,-23);
  ctx.quadraticCurveTo(Math.sin(player.phase*1.2)*9,-34, Math.sin(player.phase*1.2+1)*12,-42); ctx.stroke();
  ctx.strokeStyle="#fff"; ctx.lineWidth=5;
  ctx.beginPath(); ctx.moveTo(Math.sin(player.phase*1.2+1)*12,-42); ctx.lineTo(Math.sin(player.phase*1.2+1)*13,-47); ctx.stroke();
  // head
  ctx.fillStyle="#eec27a"; ctx.beginPath(); ctx.arc(0,26,11,0,TAU); ctx.fill();
  ctx.fillStyle="#1c1c1c"; [[-5,23],[5,23],[-4,29],[4,29]].forEach(([x,y])=>{ ctx.beginPath(); ctx.arc(x,y,1.6,0,TAU); ctx.fill(); });
  ctx.fillStyle="#eec27a"; ctx.beginPath(); ctx.arc(-9,19,4,0,TAU); ctx.arc(9,19,4,0,TAU); ctx.fill();
  ctx.fillStyle="#1c1c1c"; ctx.beginPath(); ctx.arc(-9,19,2,0,TAU); ctx.arc(9,19,2,0,TAU); ctx.fill();
  ctx.fillStyle="#222"; ctx.beginPath(); ctx.arc(0,32,3,0,TAU); ctx.fill();
  if(G.boost>0){ ctx.fillStyle="#ff3b30"; ctx.fillRect(-13,14,8,5); ctx.fillRect(5,14,8,5);
    ctx.fillStyle="#fff"; ctx.fillRect(-13,14,8,2); ctx.fillRect(5,14,8,2); }
  ctx.restore();
}
function drawPrey(p){
  ctx.save(); ctx.translate(p.x,p.y);
  const heading = Math.atan2(G.scrollSpeed-p.flee*.72, p.vx);
  ctx.rotate(heading-Math.PI/2);
  ctx.fillStyle="rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(3,5,20,12,0,0,TAU); ctx.fill();
  const body = p.kind==="zebra"?"#e8e2d2":p.kind==="warthog"?"#9a7a5c":p.kind==="springhare"?"#cbb89a":"#c98a4b";
  legPairs(p.phase, body, 12);
  ctx.fillStyle=body; ctx.beginPath(); ctx.ellipse(0,0,p.kind==="springhare"?10:13, p.kind==="springhare"?15:19,0,0,TAU); ctx.fill();
  if(p.kind==="zebra"){ ctx.strokeStyle="#333"; ctx.lineWidth=3;
    for(let i=-1;i<=1;i++){ ctx.beginPath(); ctx.moveTo(-13,i*8); ctx.lineTo(13,i*8); ctx.stroke(); } }
  if(p.kind==="antelope"){ ctx.strokeStyle="#5a4632"; ctx.lineWidth=3; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(-5,18); ctx.quadraticCurveTo(-8,30,-4,34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5,18); ctx.quadraticCurveTo(8,30,4,34); ctx.stroke(); }
  if(p.kind==="warthog"){ ctx.fillStyle="#6e563f"; ctx.beginPath(); ctx.arc(-12,10,5,0,TAU); ctx.arc(12,10,5,0,TAU); ctx.fill();
    ctx.strokeStyle="#eee"; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(-4,20); ctx.lineTo(-6,26); ctx.moveTo(4,20); ctx.lineTo(6,26); ctx.stroke(); }
  ctx.fillStyle=body; ctx.beginPath(); ctx.arc(0,19,p.kind==="springhare"?8:10,0,TAU); ctx.fill();
  ctx.fillStyle="#222"; ctx.beginPath(); ctx.arc(0,24,2.6,0,TAU); ctx.fill();
  ctx.restore();
}
function drawPred(q){
  ctx.save(); ctx.translate(q.x,q.y);
  if(q.kind==="lion" && q.state==="aim"){
    ctx.strokeStyle="rgba(255,60,40,.7)"; ctx.lineWidth=3; ctx.setLineDash([8,8]);
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(Math.cos(q.angle)*150, Math.sin(q.angle)*150); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle="rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(4,7,30,16,0,0,TAU); ctx.fill();
  ctx.rotate(q.angle-Math.PI/2);
  const body = q.kind==="lion"?"#c98d3f":"#8d8272";
  legPairs(q.phase, body, 14);
  ctx.fillStyle=body; ctx.beginPath(); ctx.ellipse(0,0,q.kind==="lion"?17:14, q.kind==="lion"?26:20,0,0,TAU); ctx.fill();
  if(q.kind==="lion"){ ctx.fillStyle="#8a5a22"; ctx.beginPath(); ctx.arc(0,24,14,0,TAU); ctx.fill();
    ctx.fillStyle="#e6b46a"; ctx.beginPath(); ctx.arc(0,26,9,0,TAU); ctx.fill(); }
  else { ctx.fillStyle="#6e6455"; ctx.beginPath(); ctx.arc(0,18,10,0,TAU); ctx.fill();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(-4,16,2,0,TAU); ctx.arc(4,16,2,0,TAU); ctx.fill(); }
  ctx.fillStyle="#222"; ctx.beginPath(); ctx.arc(0, q.kind==="lion"?33:23, 3,0,TAU); ctx.fill();
  ctx.restore();
}
function drawShoe(s){
  ctx.save(); ctx.translate(s.x,s.y+Math.sin(s.phase)*5);
  ctx.fillStyle="rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(0,10,18,7,0,0,TAU); ctx.fill();
  ctx.rotate(-.35);
  ctx.fillStyle="#ff3b30"; ctx.beginPath(); ctx.moveTo(-18,4); ctx.quadraticCurveTo(-14,-10,2,-9);
  ctx.quadraticCurveTo(16,-8,18,2); ctx.lineTo(18,8); ctx.lineTo(-18,8); ctx.closePath(); ctx.fill();
  ctx.fillStyle="#fff"; ctx.fillRect(-18,5,36,3);
  ctx.strokeStyle="#fff"; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(-8,-8); ctx.lineTo(-4,-2); ctx.moveTo(-2,-8); ctx.lineTo(2,-2); ctx.stroke();
  ctx.fillStyle="#ffd94d"; ctx.beginPath(); ctx.arc(0,-13,3+Math.sin(s.phase*2)*1.2,0,TAU); ctx.fill();
  ctx.restore();
}
/* ---------- HUD & screens ---------- */
function drawHUD(){
  ctx.save();
  ctx.fillStyle="rgba(20,30,12,.55)"; ctx.fillRect(0,0,W,54);
  ctx.fillStyle="#fff6d8"; ctx.textBaseline="top";
  ctx.font="900 20px 'Trebuchet MS',sans-serif"; ctx.textAlign="left";
  ctx.fillText("SCORE "+String(G.score).padStart(6,"0"), 14, 12);
  ctx.font="700 13px 'Trebuchet MS',sans-serif"; ctx.fillStyle="#ffd94d";
  ctx.fillText("HI "+String(G.hi).padStart(6,"0"), 14, 36);
  ctx.textAlign="center"; ctx.fillStyle="#fff6d8"; ctx.font="900 20px 'Trebuchet MS',sans-serif";
  ctx.fillText(Math.floor(G.distance)+" m", W/2, 12);
  ctx.font="700 13px 'Trebuchet MS',sans-serif"; ctx.fillStyle="#b6ff7a";
  ctx.fillText("🦌 PREY "+G.preyCaught+"   ·   LV "+G.level, W/2, 36);
  ctx.textAlign="right"; ctx.font="900 20px 'Trebuchet MS',sans-serif"; ctx.fillStyle="#fff6d8";
  ctx.fillText("🐾".repeat(Math.max(0,G.lives)) || "—", W-14, 10);
  if(muted){ ctx.font="700 13px sans-serif"; ctx.fillStyle="#aaa"; ctx.fillText("MUTED", W-14, 36); }
  if(G.boost>0){
    ctx.fillStyle="#ffd94d"; ctx.font="900 15px 'Trebuchet MS',sans-serif"; ctx.textAlign="center";
    ctx.fillText("⚡ TURBO SHOES ⚡", W/2, 62);
    ctx.fillStyle="rgba(255,255,255,.25)"; ctx.fillRect(W/2-90, 84, 180, 8);
    ctx.fillStyle="#ffd94d"; ctx.fillRect(W/2-90, 84, 180*G.boost/6, 8);
  }
  if(G.combo>1){ ctx.textAlign="center"; ctx.fillStyle="#b6ff7a";
    ctx.font="900 18px 'Trebuchet MS',sans-serif"; ctx.fillText("COMBO x"+G.combo, W/2, 100); }
  if(G.bannerT>0){ ctx.globalAlpha=Math.min(1,G.bannerT);
    ctx.textAlign="center"; ctx.font="900 30px 'Trebuchet MS',sans-serif";
    ctx.lineWidth=6; ctx.strokeStyle="rgba(0,0,0,.6)"; ctx.strokeText(G.banner, W/2, H*.3);
    ctx.fillStyle="#ffd94d"; ctx.fillText(G.banner, W/2, H*.3); ctx.globalAlpha=1; }
  ctx.restore();
}
function panel(x,y,w,h){
  ctx.fillStyle="rgba(18,32,12,.82)"; ctx.strokeStyle="#ffd94d"; ctx.lineWidth=3;
  ctx.beginPath(); ctx.roundRect(x,y,w,h,18); ctx.fill(); ctx.stroke();
}
function drawAttract(){
  ctx.fillStyle="rgba(10,20,8,.45)"; ctx.fillRect(0,0,W,H);
  const cy=H*.3, bob=Math.sin(G.time*2)*6;
  ctx.textAlign="center";
  ctx.font=`900 ${Math.min(64,W*.11)}px 'Trebuchet MS',sans-serif`;
  ctx.lineWidth=10; ctx.strokeStyle="#2b1c00"; ctx.strokeText("CHEETAH DASH", W/2, cy+bob);
  const grad=ctx.createLinearGradient(0,cy-40,0,cy+20); grad.addColorStop(0,"#ffe98a"); grad.addColorStop(1,"#f5a623");
  ctx.fillStyle=grad; ctx.fillText("CHEETAH DASH", W/2, cy+bob);
  ctx.fillStyle="#fff6d8"; ctx.font="700 18px 'Trebuchet MS',sans-serif";
  ctx.fillText("🦁  JUNGLE RUN  ·  CHASE PREY  ·  DODGE PREDATORS  🦌", W/2, cy+44);
  ctx.font="700 15px 'Trebuchet MS',sans-serif"; ctx.fillStyle="#cfe8a8";
  ctx.fillText("Catch antelope, zebras & warthogs — grab golden running shoes for TURBO.", W/2, cy+72);
  if((G.time*1.6|0)%2===0){ ctx.fillStyle="#ffd94d"; ctx.font="900 26px 'Trebuchet MS',sans-serif";
    ctx.fillText(matchMedia("(pointer:coarse)").matches ? "TAP TO RUN!" : "▶  PRESS ENTER / CLICK TO RUN", W/2, H*.72); }
  ctx.fillStyle="rgba(255,246,216,.8)"; ctx.font="700 13px 'Trebuchet MS',sans-serif";
  ctx.fillText("ARROWS / WASD — run 8 ways    ·    SPACE — pounce    ·    P — pause    ·    M — mute", W/2, H*.8);
  ctx.fillText("HI-SCORE  "+G.hi, W/2, H*.86);
}
function drawOver(){
  ctx.fillStyle="rgba(10,16,8,.6)"; ctx.fillRect(0,0,W,H);
  const w=Math.min(440,W-40), h=290, x=(W-w)/2, y=H*.32;
  panel(x,y,w,h);
  ctx.textAlign="center"; ctx.fillStyle="#ff8a7a"; ctx.font="900 42px 'Trebuchet MS',sans-serif";
  ctx.fillText("CAUGHT!", W/2, y+52);
  ctx.fillStyle="#fff6d8"; ctx.font="900 22px 'Trebuchet MS',sans-serif";
  ctx.fillText("SCORE  "+G.score, W/2, y+104);
  ctx.font="700 17px 'Trebuchet MS',sans-serif"; ctx.fillStyle="#ffd94d";
  ctx.fillText("HI-SCORE  "+G.hi+(G.score>=G.hi&&G.score>0?"  ★ NEW BEST!":""), W/2, y+136);
  ctx.fillStyle="#cfe8a8";
  ctx.fillText(`🦌 Prey caught: ${G.preyCaught}      📏 Distance: ${Math.floor(G.distance)} m`, W/2, y+170);
  if((G.time*1.6|0)%2===0){ ctx.fillStyle="#ffd94d"; ctx.font="900 20px 'Trebuchet MS',sans-serif";
    ctx.fillText("PRESS ENTER / TAP TO RUN AGAIN", W/2, y+226); }
}
function drawPaused(){
  ctx.fillStyle="rgba(0,0,0,.5)"; ctx.fillRect(0,0,W,H);
  ctx.textAlign="center"; ctx.fillStyle="#fff6d8"; ctx.font="900 44px 'Trebuchet MS',sans-serif";
  ctx.fillText("PAUSED", W/2, H*.45);
  ctx.font="700 16px 'Trebuchet MS',sans-serif"; ctx.fillText("Press P or ESC to resume", W/2, H*.45+40);
}
/* ---------- render & loop ---------- */
function render(){
  ctx.save();
  if(G.shake>0) ctx.translate(rand(-G.shake,G.shake)*.5, rand(-G.shake,G.shake)*.5);
  drawGround();
  const byY = (a,b)=>a.y-b.y;
  [...G.decor].sort(byY).forEach(drawDecor);
  [...G.rocks].sort(byY).forEach(drawRock);
  G.shoes.forEach(drawShoe);
  [...G.prey].sort(byY).forEach(drawPrey);
  [...G.preds].sort(byY).forEach(drawPred);
  drawCheetah();
  for(const p of G.parts){ ctx.globalAlpha=Math.max(0,p.t/p.max);
    ctx.fillStyle=p.color; ctx.beginPath(); ctx.arc(p.x,p.y,p.size,0,TAU); ctx.fill(); }
  ctx.globalAlpha=1;
  ctx.textAlign="center"; ctx.font="900 16px 'Trebuchet MS',sans-serif";
  for(const p of G.popups){ ctx.globalAlpha=Math.min(1,p.t*1.5);
    ctx.lineWidth=4; ctx.strokeStyle="rgba(0,0,0,.6)"; ctx.strokeText(p.text,p.x,p.y);
    ctx.fillStyle=p.color; ctx.fillText(p.text,p.x,p.y); }
  ctx.globalAlpha=1; ctx.restore();
  if(G.state==="play"){ drawHUD(); if(G.paused) drawPaused(); }
  else if(G.state==="attract") drawAttract();
  else if(G.state==="over") drawOver();
}
let last=performance.now();
function frame(now){
  const dt=Math.min(.033,(now-last)/1000); last=now;
  if(!G.paused) G.time+=dt;
  update(dt); render();
  requestAnimationFrame(frame);
}
resetPlayer();
requestAnimationFrame(frame);
