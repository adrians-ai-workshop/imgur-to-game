"use strict";
/* DOOM AT THE DINNER TABLE — cozy-cabin arena shooter. Canvas 2D, no assets. */
const cv=document.getElementById("game"), ctx=cv.getContext("2d");
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), angTo=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const rand=(a,b)=>a+Math.random()*(b-a), randi=(a,b)=>Math.floor(rand(a,b+1));
const pick=arr=>arr[Math.floor(Math.random()*arr.length)];
const TAU=Math.PI*2;
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
let W=0,H=0,DPR=1,shake=0,elapsed=0,rects=[],circles=[];
function rebuildObstacles(){
  const tw=clamp(W*0.34,260,460), th=clamp(H*0.20,110,170), sw=clamp(W*0.09,70,120);
  rects=[{x:W/2-tw/2,y:H*0.44-th/2,w:tw,h:th,kind:"table"},
    {x:18,y:H*0.52,w:sw,h:110,kind:"sideboard"},
    {x:W-18-sw,y:H*0.52,w:sw,h:110,kind:"sideboard"},
    {x:W/2-95,y:34,w:190,h:64,kind:"fireplace"}];
  circles=[{x:W*0.16,y:H*0.30,r:26,kind:"plant"},{x:W*0.84,y:H*0.30,r:26,kind:"plant"},
    {x:W/2-tw/2-38,y:H*0.44-th/2+18,r:16,kind:"chair"},{x:W/2+tw/2+38,y:H*0.44-th/2+18,r:16,kind:"chair"},
    {x:W/2-tw/2-38,y:H*0.44+th/2-18,r:16,kind:"chair"},{x:W/2+tw/2+38,y:H*0.44+th/2-18,r:16,kind:"chair"}];
}
let player=null;
function resize(){DPR=Math.min(window.devicePixelRatio||1,2);W=window.innerWidth;H=window.innerHeight;
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);
  rebuildObstacles(); if(player){player.x=clamp(player.x,40,W-40);player.y=clamp(player.y,120,H-40);}}
window.addEventListener("resize",resize);
/* ---- AUDIO ---- */
let AC=null,master=null,musicOn=true,muted=false,musicTimer=null,musicStep=0;
function initAudio(){ if(AC){if(AC.state==="suspended")AC.resume();return;}
  try{AC=new (window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=.5;master.connect(AC.destination);}catch(e){AC=null;} }
function tone(f,dur,type="square",vol=.12,slide=0,delay=0){ if(!AC||muted)return;
  const t=AC.currentTime+delay,o=AC.createOscillator(),g=AC.createGain();
  o.type=type;o.frequency.setValueAtTime(f,t); if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,f+slide),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.02); }
function noiseS(dur=.15,vol=.15,freq=900,delay=0){ if(!AC||muted)return;
  const t=AC.currentTime+delay,len=Math.max(1,AC.sampleRate*dur|0),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
  const s=AC.createBufferSource();s.buffer=buf;const f=AC.createBiquadFilter();f.type="lowpass";f.frequency.value=freq;
  const g=AC.createGain();g.gain.value=vol;s.connect(f);f.connect(g);g.connect(master);s.start(t); }
const sfx={
  shoot(k){ if(k==="flame")noiseS(.09,.10,1400); else if(k==="surge")tone(980,.07,"sawtooth",.07,-520);
    else if(k==="shield")tone(240,.09,"square",.09,-90); else tone(620,.07,"square",.08,-300); },
  eshoot(){tone(300,.1,"sawtooth",.05,-120);}, hit(){tone(180,.05,"square",.06,-60);},
  boom(){noiseS(.35,.28,500);tone(90,.3,"sine",.22,-40);},
  hurt(){tone(140,.15,"sawtooth",.12,-50);noiseS(.1,.1,700);},
  dash(){noiseS(.16,.12,2400);tone(420,.14,"sine",.06,500);},
  pickup(){tone(660,.09,"sine",.12);tone(990,.12,"sine",.12,0,.07);},
  special(){tone(220,.35,"sawtooth",.14,700);noiseS(.25,.12,1800);},
  switchH(){tone(520,.08,"triangle",.12);tone(780,.1,"triangle",.12,0,.06);},
  down(){tone(300,.4,"sawtooth",.14,-220);},
  boss(){tone(70,.7,"sawtooth",.2,-20);noiseS(.6,.2,300);tone(140,.5,"square",.12,-60,.1);},
  wave(){tone(392,.12,"triangle",.13);tone(523,.12,"triangle",.13,0,.11);tone(659,.2,"triangle",.13,0,.22);},
  ui(){tone(700,.07,"sine",.1);}
};
function startMusic(){ if(!AC||musicTimer)return;
  const bass=[110,110,131,110,98,98,110,147,110,110,131,165,147,131,110,98];
  musicTimer=setInterval(()=>{ if(!musicOn||muted||mode!=="playing")return; const s=musicStep++%16;
    tone(bass[s],.16,"triangle",.10); if(s%4===2)noiseS(.04,.045,6000); if(s%8===0)tone(440,.2,"sine",.035); },150); }
/* ---- INPUT ---- */
const keys=new Set(), mouse={x:innerWidth/2,y:innerHeight/2,down:false};
let touchMode=false;
const touch={moveId:null,aimId:null,mx:0,my:0,ax:0,ay:0,aimActive:false,mvx:0,mvy:0};
window.addEventListener("keydown",e=>{
  if([" ","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key))e.preventDefault();
  if(e.repeat)return; keys.add(e.key.toLowerCase());
  if(e.key==="Enter"&&(mode==="attract"||mode==="over"||mode==="win"))startGame();
  if((e.key==="p"||e.key==="P"||e.key==="Escape")&&(mode==="playing"||mode==="paused"))togglePause();
  if(e.key.toLowerCase()==="m"){muted=!muted; if(master)master.gain.value=muted?0:.5;}
  if(e.key.toLowerCase()==="f"){ if(document.fullscreenElement)document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(()=>{}); }
  if(mode==="playing"){
    if(e.key.toLowerCase()==="q")switchHero(1);
    if(["1","2","3","4"].includes(e.key))switchHero(parseInt(e.key,10)-1,true);
    if(e.key===" ")tryDash();
    if(e.key.toLowerCase()==="e")useSpecial();
  }});
window.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));
window.addEventListener("mousemove",e=>{mouse.x=e.clientX;mouse.y=e.clientY;});
window.addEventListener("mousedown",e=>{ if(e.target.closest("button")||e.target.closest(".overlay"))return; mouse.down=true; });
window.addEventListener("mouseup",()=>mouse.down=false);
window.addEventListener("blur",()=>{mouse.down=false;keys.clear();if(mode==="playing")togglePause();});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&mode==="playing")togglePause();});
cv.addEventListener("contextmenu",e=>e.preventDefault());
cv.addEventListener("touchstart",e=>{e.preventDefault();touchMode=true;$("touch-ui").classList.remove("hidden");initAudio();
  for(const t of e.changedTouches){
    if(t.clientX<W/2&&touch.moveId===null){touch.moveId=t.identifier;touch.mx=t.clientX;touch.my=t.clientY;touch.mvx=0;touch.mvy=0;}
    else if(touch.aimId===null){touch.aimId=t.identifier;touch.ax=t.clientX;touch.ay=t.clientY;touch.aimActive=false;}
  }},{passive:false});
cv.addEventListener("touchmove",e=>{e.preventDefault();
  for(const t of e.changedTouches){
    if(t.identifier===touch.moveId){const dx=t.clientX-touch.mx,dy=t.clientY-touch.my,d=Math.hypot(dx,dy);
      if(d>40){touch.mvx=dx/d;touch.mvy=dy/d;}else{touch.mvx=0;touch.mvy=0;}}
    if(t.identifier===touch.aimId){const dx=t.clientX-touch.ax,dy=t.clientY-touch.ay;
      if(Math.hypot(dx,dy)>14){touch.aimActive=true;mouse.x=touch.ax+dx*3;mouse.y=touch.ay+dy*3;mouse.down=true;}}
  }},{passive:false});
function endTouch(e){for(const t of e.changedTouches){
  if(t.identifier===touch.moveId)touch.moveId=null;
  if(t.identifier===touch.aimId){touch.aimId=null;touch.aimActive=false;mouse.down=false;}}}
cv.addEventListener("touchend",endTouch);cv.addEventListener("touchcancel",endTouch);
$("btn-dash").addEventListener("click",()=>{initAudio();tryDash();});
$("btn-special").addEventListener("click",()=>{initAudio();useSpecial();});
$("btn-switch").addEventListener("click",()=>{initAudio();switchHero(1);});
/* ---- HEROES & STATE ---- */
const HERO_DEFS=[
 {id:"stretch",name:"STRETCH",color:"#3f9dff",accent:"#dff1ff",dark:"#1c5cb8",trim:"#ffffff",skin:"#f2c9a0",hair:"#5a3a22",hp:110,speed:250,dmg:13,rate:.22,bspeed:720,r:17,special:"ELASTIC LASH"},
 {id:"flame",name:"FLAME",color:"#ff7a2e",accent:"#ffe9a8",dark:"#c14e10",trim:"#fff3c4",skin:"#f7d2ae",hair:"#f2c94c",hp:85,speed:295,dmg:9,rate:.14,bspeed:640,r:16,special:"INFERNO BURST"},
 {id:"shield",name:"BULWARK",color:"#2ed8a8",accent:"#d8fff2",dark:"#14755c",trim:"#bfffe9",skin:"#c98f5e",hair:"#222222",hp:170,speed:205,dmg:20,rate:.42,bspeed:600,r:20,special:"AEGIS DOME"},
 {id:"surge",name:"SURGE",color:"#b388ff",accent:"#efe6ff",dark:"#6d3fd4",trim:"#e6d9ff",skin:"#f2c9a0",hair:"#1c1c2a",hp:90,speed:275,dmg:11,rate:.17,bspeed:860,r:16,special:"OVERCHARGE"}
];
let mode="attract", wave=1, score=0, high=+(localStorage.getItem("doomDinnerHigh")||0);
let heroes=[], heroIdx=0, bullets=[], ebullets=[], enemies=[], pending=[], particles=[], texts=[], rings=[], beams=[], pickups=[];
let spawnQueue=[], spawnTimer=0, waveState="idle", waveClearT=0, combo=0, comboT=0, kills=0, boss=null, bossSummonT=0;
let highShown=high;
function makeHero(d,i){return{...d,idx:i,hp:d.hp,energy:35,fireCd:0,dashCd:0,dashT:0,shieldT:0,overT:0,hurtT:0,downT:0,
  hx:W/2-140+i*90, hy:H*0.62, aim:0, walk:0};}
function resetGame(){
  heroes=HERO_DEFS.map(makeHero); heroIdx=0;
  player=heroes[0]; player.x=W/2; player.y=H*0.62;
  bullets=[];ebullets=[];enemies=[];pending=[];particles=[];texts=[];rings=[];beams=[];pickups=[];
  score=0;wave=1;combo=0;comboT=0;kills=0;boss=null;spawnQueue=[];waveState="idle";
  buildHeroCards(); updateHUD();
  startWave(1);
}
function cur(){return heroes[heroIdx];}
/* ---- WAVES & SPAWNING ---- */
const SPAWN_SPOTS=()=>[
  {x:46,y:H*0.42,label:"WEST DOOR"},{x:W-46,y:H*0.42,label:"EAST DOOR"},
  {x:W*0.30,y:118,label:"NORTH WINDOW"},{x:W*0.70,y:118,label:"NORTH WINDOW"},
  {x:W/2,y:H-46,label:"SOUTH DOOR"},{x:W/2,y:120,label:"FIREPLACE"}];
const ENEMY_DEFS={
  bot:{hp:26,speed:118,r:17,dmg:10,score:100,color:"#8a93a6"},
  drone:{hp:16,speed:135,r:14,dmg:8,score:150,color:"#c9d2e0",fly:true},
  cultist:{hp:42,speed:82,r:17,dmg:12,score:200,color:"#2b2233"},
  brute:{hp:190,speed:58,r:28,dmg:22,score:500,color:"#4a4f5e"}
};
function buildWave(n){
  const q=[]; const push=(t,c)=>{for(let i=0;i<c;i++)q.push(t);};
  push("bot",3+n); if(n>=2)push("drone",1+n); if(n>=3)push("cultist",1+Math.floor(n/2));
  if(n>=4)push("brute",1+Math.floor((n-2)/3)); if(n>=6)push("drone",n-4); if(n>=7)push("cultist",Math.floor(n/2));
  // shuffle, keep first few easy
  for(let i=q.length-1;i>4;i--){const j=randi(0,i);[q[i],q[j]]=[q[j],q[i]];}
  return q;
}
function startWave(n){
  wave=n; waveState="spawning"; spawnTimer=.6; spawnQueue = n===10 ? [] : buildWave(n);
  $("boss-bar").classList.add("hidden"); boss=null;
  if(n===10){ showBanner("👁 WAVE 10 — THE CLOAKED ONE","DINNER IS CANCELLED. END HIM."); sfx.boss(); bossSummonT=1.6; }
  else { showBanner("WAVE "+n, n===1?"THEY'RE BREACHING THE CABIN!": n===5?"BRUTES IN THE ROOM!":"HOLD THE TABLE!"); sfx.wave(); }
  updateHUD();
}
function spawnEnemy(type,spot){
  const d=ENEMY_DEFS[type], hpMul=1+(wave-1)*.09;
  enemies.push({type,x:spot.x,y:spot.y,hp:Math.round(d.hp*hpMul),maxHp:Math.round(d.hp*hpMul),
    speed:d.speed*rand(.9,1.1),r:d.r,dmg:d.dmg,score:d.score,color:d.color,fly:!!d.fly,
    shootCd:rand(1,2),hitCd:0,burn:0,flash:0,walk:rand(0,TAU),chargeT:0,vx:0,vy:0});
  burst(spot.x,spot.y,"#ffcf6e",8,120);
}
function queueSpawn(type){
  const spot=pick(SPAWN_SPOTS());
  pending.push({type,x:spot.x,y:spot.y,t:.75,label:spot.label});
}
/* ---- COLLISION HELPERS ---- */
function pushOut(e){
  if(e.fly) return;
  for(const r of rects){
    if(e.x+e.r>r.x&&e.x-e.r<r.x+r.w&&e.y+e.r>r.y&&e.y-e.r<r.y+r.h){
      const dl=e.x+e.r-r.x, dr=r.x+r.w-(e.x-e.r), dt=e.y+e.r-r.y, db=r.y+r.h-(e.y-e.r);
      const m=Math.min(dl,dr,dt,db);
      if(m===dl)e.x=r.x-e.r; else if(m===dr)e.x=r.x+r.w+e.r; else if(m===dt)e.y=r.y-e.r; else e.y=r.y+r.h+e.r;
    }}
  for(const c of circles){
    const dx=e.x-c.x,dy=e.y-c.y,d=Math.hypot(dx,dy),min=e.r+c.r*.8;
    if(d>0&&d<min){e.x=c.x+dx/d*min;e.y=c.y+dy/d*min;}
  }
}
function bulletBlocked(b){
  for(const r of rects){ if(r.kind==="fireplace")continue;
    if(b.x>r.x&&b.x<r.x+r.w&&b.y>r.y&&b.y<r.y+r.h) return true; }
  return false;
}
function clampArena(e,top=112){ e.x=clamp(e.x,30,W-30); e.y=clamp(e.y,top,H-30); }
/* ---- FX ---- */
function burst(x,y,color,n=10,spd=180){ for(let i=0;i<n;i++){const a=rand(0,TAU),s=rand(spd*.3,spd);
  particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rand(.25,.55),max:.55,color,r:rand(2,4.5)}); } }
function floatText(x,y,str,color="#ffe9a8"){ texts.push({x,y,str,color,life:1}); }
function addScore(base,x,y){ const mult=1+Math.min(4,Math.floor(combo/4));
  const v=base*mult; score+=v; if(x!==undefined) floatText(x,y-18,"+"+v+(mult>1?" x"+mult:""),"#ffe23d"); }
/* ---- PLAYER ACTIONS ---- */
function switchHero(dirOrIdx,absolute=false){
  if(mode!=="playing")return;
  let next;
  if(absolute) next=dirOrIdx; else { next=(heroIdx+dirOrIdx+heroes.length)%heroes.length; }
  if(next===heroIdx||heroes[next].downT>0){ if(!absolute) { // find next alive
      let found=false;
      for(let k=1;k<heroes.length;k++){ const cand=(heroIdx+k)%heroes.length; if(heroes[cand].downT<=0){next=cand;found=true;break;} }
      if(!found) return;
    } else return; }
  const old=cur(); const nx=old.x, ny=old.y;
  heroIdx=next; const h=cur(); h.x=nx; h.y=ny; h.dashT=0; player=h;
  burst(nx,ny,h.color,14,200); sfx.switchH(); updateHUD();
}
function tryDash(){
  const p=cur(); if(!p||p.downT>0||p.dashCd>0||mode!=="playing")return;
  let mx=(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0);
  let my=(keys.has("s")||keys.has("arrowdown")?1:0)-(keys.has("w")||keys.has("arrowup")?1:0);
  if(touch.mvx||touch.mvy){mx=touch.mvx;my=touch.mvy;}
  if(!mx&&!my){mx=Math.cos(p.aim);my=Math.sin(p.aim);}
  const d=Math.hypot(mx,my)||1; p.dvx=mx/d*900; p.dvy=my/d*900;
  p.dashT=.18; p.dashCd=1.5; sfx.dash(); burst(p.x,p.y,"#7ee7ff",8,140);
}
function useSpecial(){
  const p=cur(); if(!p||p.downT>0||p.energy<100||mode!=="playing")return;
  p.energy=0; sfx.special(); shake=Math.max(shake,7);
  if(p.id==="stretch"){
    const ex=p.x+Math.cos(p.aim)*540, ey=p.y+Math.sin(p.aim)*540;
    beams.push({x1:p.x,y1:p.y,x2:ex,y2:ey,life:.22,color:"#7ec8ff"});
    for(const e of enemies){ const d=dist(p,e);
      const proj=(e.x-p.x)*Math.cos(p.aim)+(e.y-p.y)*Math.sin(p.aim);
      const perp=Math.abs(-(e.x-p.x)*Math.sin(p.aim)+(e.y-p.y)*Math.cos(p.aim));
      if(proj>0&&proj<560&&perp<e.r+14) damageEnemy(e,60,p); }
    burst(p.x+Math.cos(p.aim)*60,p.y+Math.sin(p.aim)*60,"#7ec8ff",16,260);
  } else if(p.id==="flame"){
    for(let i=0;i<16;i++){ const a=p.aim+rand(-.65,.65), sp=rand(420,680);
      bullets.push({x:p.x+Math.cos(a)*20,y:p.y+Math.sin(a)*20,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,
        dmg:14,friendly:true,life:.55,r:6,color:"#ff8a2e",burn:true,kind:"flame"}); }
    rings.push({x:p.x,y:p.y,r:20,max:170,life:.3,maxLife:.3,color:"#ff9d2e"});
  } else if(p.id==="shield"){
    p.shieldT=2.6; rings.push({x:p.x,y:p.y,r:20,max:150,life:.4,maxLife:.4,color:"#2ed8a8"});
    for(const e of enemies) if(dist(p,e)<155){ const a=angTo(p,e); e.x+=Math.cos(a)*46; e.y+=Math.sin(a)*46; damageEnemy(e,10,p); }
  } else if(p.id==="surge"){
    p.overT=4; rings.push({x:p.x,y:p.y,r:20,max:130,life:.35,maxLife:.35,color:"#b388ff"});
    burst(p.x,p.y,"#b388ff",20,260);
  }
  updateHUD();
}
/* ---- DAMAGE ---- */
function damageEnemy(e,dmg,p){
  if(e.hp<=0)return; e.hp-=dmg; e.flash=.12;
  if(p&&p.downT<=0) p.energy=clamp(p.energy+4,0,100);
  burst(e.x,e.y,"#ffd23d",3,130); sfx.hit();
  if(e.hp<=0) killEnemy(e);
}
function killEnemy(e){
  if(e.hp<=0&&!e.isBoss&&e._dead) return; e._dead=true; e.hp=0; kills++; combo++; comboT=3;
  addScore(e.score,e.x,e.y); burst(e.x,e.y,e.color,e.type==="boss"?50:16,e.type==="boss"?320:220);
  burst(e.x,e.y,"#ff9d2e",10,200);
  if(e.type==="brute"||e.type==="boss"){shake=Math.max(shake,e.type==="boss"?18:10);sfx.boom();} else sfx.hit();
  if(e.isBoss){ boss=null; $("boss-bar").classList.add("hidden"); endGame(true); return; }
  if(Math.random()<.18) pickups.push({x:e.x,y:e.y,kind:pick(["cake","cake","coffee","star"]),t:rand(0,TAU),life:12});
}
function damagePlayer(dmg){
  const p=cur(); if(!p||p.downT>0||p.dashT>0||p.shieldT>0||mode!=="playing")return;
  p.hp-=dmg; p.hurtT=.25; combo=0; shake=Math.max(shake,6); sfx.hurt();
  burst(p.x,p.y,"#ff5b4d",10,180); floatText(p.x,p.y-26,"-"+dmg,"#ff7a6e");
  if(p.hp<=0){
    p.hp=0; p.downT=6; sfx.down(); burst(p.x,p.y,p.color,24,260);
    floatText(p.x,p.y-30,p.name+" IS DOWN!","#ff9d2e");
    let alive=false; for(const h of heroes) if(h!==p&&h.downT<=0) alive=true;
    if(!alive){ endGame(false); return; }
    switchHero(1);
  }
  updateHUD();
}
function enemyShoot(e,spread=0){
  const p=cur(); if(!p||p.downT>0)return;
  const a=angTo(e,p)+rand(-spread,spread), sp=e.type==="boss"?300:260;
  ebullets.push({x:e.x,y:e.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,dmg:e.dmg,life:2.2,r:6,
    color:e.type==="boss"?"#ff4d6e":"#8dff57"}); sfx.eshoot();
}
function spawnBoss(){
  boss={type:"boss",isBoss:true,x:W/2,y:170,hp:900,maxHp:900,speed:98,r:30,dmg:18,score:5000,color:"#14101c",
    fly:false,shootCd:1,hitCd:0,burn:0,flash:0,walk:0,attackCd:2.2,phase:1,_dead:false};
  enemies.push(boss); $("boss-bar").classList.remove("hidden");
  showBanner("👁 THE CLOAKED ONE","“I CAME FOR THE CAKE. NOW I TAKE THE HOUSE.”"); sfx.boss(); shake=14;
}
/* ---- UPDATES ---- */
function updatePlayer(dt){
  const p=cur(); if(!p)return;
  for(const h of heroes){ if(h.downT>0){ h.downT-=dt;
    if(h.downT<=0){ h.hp=HERO_DEFS[h.idx].hp; h.x=h.hx; h.y=h.hy; h.energy=60;
      floatText(h.hx,h.hy-28,h.name+" BACK!","#5be37a"); burst(h.hx,h.hy,h.color,16,200); } } }
  if(p.downT>0) return;
  p.fireCd=Math.max(0,p.fireCd-dt); p.dashCd=Math.max(0,p.dashCd-dt);
  p.dashT=Math.max(0,p.dashT-dt); p.shieldT=Math.max(0,p.shieldT-dt);
  p.overT=Math.max(0,p.overT-dt); p.hurtT=Math.max(0,p.hurtT-dt);
  p.aim=angTo(p,mouse);
  let mx=(keys.has("d")||keys.has("arrowright")?1:0)-(keys.has("a")||keys.has("arrowleft")?1:0);
  let my=(keys.has("s")||keys.has("arrowdown")?1:0)-(keys.has("w")||keys.has("arrowup")?1:0);
  if(touch.mvx||touch.mvy){mx=touch.mvx;my=touch.mvy;}
  const sp=p.speed*(p.overT>0?1.25:1), d=Math.hypot(mx,my)||1;
  if(p.dashT>0){ p.x+=(p.dvx||0)*dt; p.y+=(p.dvy||0)*dt; }
  else if(mx||my){ p.x+=mx/d*sp*dt; p.y+=my/d*sp*dt; p.walk+=dt*11; }
  pushOut(p); clampArena(p);
  if(mouse.down&&p.fireCd<=0){
    const a=p.aim+rand(-.03,.03), bs=p.bspeed*(p.overT>0?1.35:1);
    bullets.push({x:p.x+Math.cos(a)*22,y:p.y+Math.sin(a)*22,vx:Math.cos(a)*bs,vy:Math.sin(a)*bs,
      dmg:p.dmg,friendly:true,life:.9,r:5,color:p.color,kind:p.id});
    p.fireCd=p.rate*(p.overT>0?.45:1); sfx.shoot(p.id);
  }
}
function updateEnemies(dt){
  const p=cur();
  for(const e of enemies){
    if(e.hp<=0) continue;
    e.flash=Math.max(0,e.flash-dt); e.hitCd=Math.max(0,e.hitCd-dt); e.walk+=dt*8;
    if(e.burn>0){ e.burn-=dt; e.hp-=9*dt;
      if(Math.random()<.3)particles.push({x:e.x+rand(-8,8),y:e.y-8,vx:0,vy:-60,life:.3,max:.3,color:"#ff8a2e",r:3});
      if(e.hp<=0){ killEnemy(e); continue; } }
    if(!p||p.downT>0) continue;
    const d=dist(e,p), a=angTo(e,p); e.face=a;
    if(e.isBoss) updateBoss(e,dt,d,a);
    else if(e.type==="bot"){
      e.x+=Math.cos(a)*e.speed*dt; e.y+=Math.sin(a)*e.speed*dt;
      if(d<e.r+p.r+2&&e.hitCd<=0){ damagePlayer(e.dmg); e.hitCd=.8; }
    } else if(e.type==="drone"){
      const want=190;
      e.x+=Math.cos(a)*(d>want?e.speed:-e.speed*.6)*dt+Math.cos(e.walk*.7)*30*dt;
      e.y+=Math.sin(a)*(d>want?e.speed:-e.speed*.6)*dt+Math.sin(e.walk*.9)*30*dt;
      e.shootCd-=dt; if(e.shootCd<=0&&d<520){ enemyShoot(e,.15); e.shootCd=rand(1.8,2.6); }
      if(d<e.r+p.r+2&&e.hitCd<=0){ damagePlayer(e.dmg); e.hitCd=.8; }
    } else if(e.type==="cultist"){
      const want=250;
      e.x+=Math.cos(a)*(d>want?e.speed:-e.speed*.7)*dt; e.y+=Math.sin(a)*(d>want?e.speed:-e.speed*.7)*dt;
      e.shootCd-=dt; if(e.shootCd<=0&&d<560){ enemyShoot(e,.1); e.shootCd=rand(1.6,2.3); }
      if(d<e.r+p.r+2&&e.hitCd<=0){ damagePlayer(e.dmg); e.hitCd=.8; }
    } else if(e.type==="brute"){
      if(e.chargeT>0){ e.chargeT-=dt; e.x+=e.vx*dt; e.y+=e.vy*dt; }
      else { e.x+=Math.cos(a)*e.speed*dt; e.y+=Math.sin(a)*e.speed*dt;
        if(d<270&&Math.random()<.008){ e.chargeT=.55; e.vx=Math.cos(a)*330; e.vy=Math.sin(a)*330; shake=Math.max(shake,4); } }
      if(d<e.r+p.r+2&&e.hitCd<=0){ damagePlayer(e.dmg); e.hitCd=.9; }
    }
    if(!e.fly) pushOut(e); clampArena(e,112);
  }
  enemies=enemies.filter(e=>e.hp>0);
  if(boss&&boss.hp<=0) boss=null;
}
function updateBoss(e,dt,d,a){
  e.phase=e.hp<e.maxHp*.5?2:1; e.speed=e.phase===2?132:98;
  e.x+=Math.cos(a)*e.speed*dt; e.y+=Math.sin(a)*e.speed*dt;
  if(d<e.r+cur().r+2&&e.hitCd<=0){ damagePlayer(e.dmg); e.hitCd=.8; }
  e.attackCd-=dt; if(e.attackCd>0) return;
  e.attackCd=e.phase===2?rand(1.7,2.4):rand(2.4,3.2);
  const roll=Math.random();
  if(roll<.45){
    const n=e.phase===2?18:13;
    for(let i=0;i<n;i++){ const ang=i/n*TAU+rand(-.08,.08);
      ebullets.push({x:e.x,y:e.y,vx:Math.cos(ang)*300,vy:Math.sin(ang)*300,dmg:14,life:1.8,r:7,color:"#ff4d6e"}); }
    sfx.boss(); shake=Math.max(shake,8);
    rings.push({x:e.x,y:e.y,r:20,max:120,life:.3,maxLife:.3,color:"#ff4d6e"});
  } else if(roll<.75){
    for(let i=0;i<3;i++) queueSpawn(pick(["bot","drone","cultist"]));
    showBanner("THE CLOAK SUMMONS!","MINIONS AT THE DOORS!"); sfx.boss();
  } else {
    const ta=rand(0,TAU);
    e.x=clamp(cur().x+Math.cos(ta)*150,60,W-60); e.y=clamp(cur().y+Math.sin(ta)*150,140,H-60);
    burst(e.x,e.y,"#b388ff",22,280);
    rings.push({x:e.x,y:e.y,r:20,max:130,life:.35,maxLife:.35,color:"#b388ff"});
    if(dist(e,cur())<135) damagePlayer(16);
  }
}
function updateBullets(dt){
  const p=cur();
  for(let i=bullets.length-1;i>=0;i--){ const b=bullets[i];
    b.x+=b.vx*dt; b.y+=b.vy*dt; b.life-=dt;
    if(b.life<=0||b.x<20||b.x>W-20||b.y<106||b.y>H-20){ bullets.splice(i,1); continue; }
    if(bulletBlocked(b)){ burst(b.x,b.y,"#ffcf6e",4,120); bullets.splice(i,1); continue; }
    for(const e of enemies){ if(e.hp<=0)continue;
      if(Math.hypot(e.x-b.x,e.y-b.y)<e.r+b.r){ if(b.burn)e.burn=1.6; damageEnemy(e,b.dmg,p); bullets.splice(i,1); break; } }
  }
  for(let i=ebullets.length-1;i>=0;i--){ const b=ebullets[i];
    b.x+=b.vx*dt; b.y+=b.vy*dt; b.life-=dt;
    if(b.life<=0||b.x<20||b.x>W-20||b.y<106||b.y>H-20){ ebullets.splice(i,1); continue; }
    if(bulletBlocked(b)){ burst(b.x,b.y,"#8dff57",3,100); ebullets.splice(i,1); continue; }
    if(p&&p.downT<=0&&Math.hypot(p.x-b.x,p.y-b.y)<p.r+b.r){ damagePlayer(b.dmg); ebullets.splice(i,1); }
  }
}
function updatePickups(dt){
  const p=cur();
  for(let i=pickups.length-1;i>=0;i--){ const k=pickups[i]; k.t+=dt*3; k.life-=dt;
    if(k.life<=0){ pickups.splice(i,1); continue; }
    if(p&&p.downT<=0&&Math.hypot(p.x-k.x,p.y-k.y)<34){
      if(k.kind==="cake"){ p.hp=clamp(p.hp+20,0,HERO_DEFS[p.idx].hp); floatText(p.x,p.y-28,"+20 CAKE","#ffb3d9"); }
      if(k.kind==="coffee"){ p.energy=clamp(p.energy+45,0,100); floatText(p.x,p.y-28,"+ENERGY","#ffe23d"); }
      if(k.kind==="star"){ addScore(250,p.x,p.y); floatText(p.x,p.y-28,"FAMILY STAR!","#ffe23d"); }
      sfx.pickup(); burst(k.x,k.y,"#ffe23d",10,160); pickups.splice(i,1); updateHUD();
    } }
}
function updateWave(dt){
  if(waveState==="spawning"){
    if(wave===10&&!boss){ bossSummonT-=dt; if(bossSummonT<=0){ spawnBoss(); waveState="boss"; } }
    else if(spawnQueue.length){ spawnTimer-=dt;
      if(spawnTimer<=0){ spawnTimer=clamp(1.15-wave*.06,.42,1.1); queueSpawn(spawnQueue.shift()); } }
  }
  for(let i=pending.length-1;i>=0;i--){ pending[i].t-=dt;
    if(pending[i].t<=0){ spawnEnemy(pending[i].type,pending[i]); pending.splice(i,1); } }
  const done=waveState!=="clear"&&waveState!=="boss"&&wave!==10&&spawnQueue.length===0&&pending.length===0&&enemies.length===0;
  if(done){ waveState="clear"; waveClearT=2.6;
    for(const h of heroes) if(h.downT<=0) h.hp=clamp(h.hp+12,0,HERO_DEFS[h.idx].hp);
    showBanner("TABLE HELD!","WAVE "+wave+" CLEARED — CAKE REMAINS"); sfx.wave(); }
  if(waveState==="clear"){ waveClearT-=dt; if(waveClearT<=0) startWave(wave+1); }
}
function updateFx(dt){
  for(let i=particles.length-1;i>=0;i--){ const q=particles[i]; q.life-=dt; q.x+=q.vx*dt; q.y+=q.vy*dt; q.vx*=.92; q.vy*=.92;
    if(q.life<=0) particles.splice(i,1); }
  for(let i=texts.length-1;i>=0;i--){ texts[i].life-=dt*.8; texts[i].y-=36*dt; if(texts[i].life<=0) texts.splice(i,1); }
  for(let i=rings.length-1;i>=0;i--){ const r=rings[i]; r.life-=dt; r.r=lerp(r.max,20,Math.max(0,r.life/r.maxLife));
    if(r.life<=0) rings.splice(i,1); }
  for(let i=beams.length-1;i>=0;i--){ beams[i].life-=dt; if(beams[i].life<=0) beams.splice(i,1); }
  if(comboT>0){ comboT-=dt; if(comboT<=0) combo=0; }
  shake=Math.max(0,shake-40*dt);
}
function update(dt){
  elapsed+=dt; updatePlayer(dt); updateEnemies(dt); updateBullets(dt);
  updatePickups(dt); updateWave(dt); updateFx(dt); updateHUD();
}
/* ---- HUD / FLOW ---- */
function buildHeroCards(){
  const wrap=$("hero-cards"); wrap.innerHTML="";
  heroes.forEach((h,i)=>{ const d=document.createElement("div"); d.className="hero-card"; d.id="card-"+i;
    d.innerHTML=`<b style="color:${h.color}">${h.name}</b><div class="hpbar"><div class="hpfill" id="hp-${i}"></div></div><span class="key">[${i+1}] READY</span>`;
    wrap.appendChild(d); });
}
function updateHUD(){
  if(!heroes.length) return;
  $("wave-num").textContent=wave+" / 10";
  $("enemies-left").textContent="HOSTILES: "+(spawnQueue.length+pending.length+enemies.length);
  $("score").textContent=score.toLocaleString(); $("high").textContent=Math.max(high,score).toLocaleString();
  $("combo").textContent="COMBO x"+(1+Math.min(4,Math.floor(combo/4)))+" ("+combo+")";
  const p=cur(); if(!p) return;
  $("dash-bar").style.width=(p.dashCd<=0?100:(1-p.dashCd/1.5)*100)+"%";
  $("dash-state").textContent=p.dashCd<=0?"SPACE — READY":"DASH…";
  $("energy-fill").style.width=p.energy+"%";
  $("special-name").textContent=p.special+(p.energy>=100?" — READY!":"");
  if(boss) $("boss-fill").style.width=clamp(boss.hp/boss.maxHp*100,0,100)+"%";
  heroes.forEach((h,i)=>{ const card=$("card-"+i); if(!card)return;
    card.classList.toggle("active",i===heroIdx); card.classList.toggle("down",h.downT>0);
    const bar=$("hp-"+i); if(bar) bar.style.width=clamp(h.hp/HERO_DEFS[i].hp*100,0,100)+"%";
    const key=card.querySelector(".key"); if(key) key.textContent="["+(i+1)+"] "+(h.downT>0?Math.ceil(h.downT)+"s":"READY");
  });
}
let bannerTimer=null;
function showBanner(title,sub){
  const b=$("banner"); $("banner-title").textContent=title; $("banner-sub").textContent=sub||"";
  b.classList.remove("hidden"); b.style.animation="none"; void b.offsetWidth; b.style.animation="";
  clearTimeout(bannerTimer); bannerTimer=setTimeout(()=>b.classList.add("hidden"),2400);
}
function startGame(){
  initAudio(); startMusic(); sfx.ui();
  $("attract").classList.add("hidden"); $("end").classList.add("hidden"); $("pause").classList.add("hidden");
  $("hud").classList.remove("hidden"); $("hud").setAttribute("aria-hidden","false");
  if(touchMode) $("touch-ui").classList.remove("hidden");
  mode="playing"; resetGame();
}
function togglePause(){
  if(mode==="playing"){ mode="paused"; $("pause").classList.remove("hidden"); }
  else if(mode==="paused"){ mode="playing"; $("pause").classList.add("hidden"); }
}
function endGame(won){
  mode=won?"win":"over"; mouse.down=false;
  if(score>high){ high=score; localStorage.setItem("doomDinnerHigh",high); }
  $("end-title").textContent=won?"DINNER SAVED!":"THE CLOAK WINS";
  $("end-text").textContent=won
    ?"The Cloaked One vanishes into the chandelier light. The family finishes the cake — all of it. Somebody still owes dessert duty."
    :"The family hits the floor, the cake is ruined, and the Cloaked One sits down at the head of the table. He brought his own fork.";
  $("end-stats").textContent=`SCORE ${score.toLocaleString()} · BEST ${high.toLocaleString()} · WAVE ${wave}/10 · KILLS ${kills}`;
  $("end").classList.remove("hidden"); $("boss-bar").classList.add("hidden");
  if(won) sfx.wave(); else sfx.boss();
  updateHUD();
}
$("start-btn").addEventListener("click",startGame);
$("resume-btn").addEventListener("click",()=>{sfx.ui();togglePause();});
$("restart-btn").addEventListener("click",startGame);
$("again-btn").addEventListener("click",startGame);
$("quit-btn").addEventListener("click",()=>{ mode="attract"; $("pause").classList.add("hidden"); $("hud").classList.add("hidden"); $("attract").classList.remove("hidden"); });
$("menu-btn").addEventListener("click",()=>{ mode="attract"; $("end").classList.add("hidden"); $("hud").classList.add("hidden"); $("attract").classList.remove("hidden"); });
/* ---- RENDERING ---- */
function drawFlame(x,y,s,t){
  ctx.save(); ctx.translate(x,y);
  for(let i=0;i<3;i++){ const h=(22+Math.sin(t*11+i*2.1)*6)*s, w=(12-i*3)*s;
    ctx.fillStyle=["#ffdd66","#ff9d2e","#ff5b2e"][i];
    ctx.beginPath(); ctx.moveTo(-w,0); ctx.quadraticCurveTo(-w*.4,-h,0,-h-8*s);
    ctx.quadraticCurveTo(w*.4,-h,w,0); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
function drawCabin(){
  // floor planks
  for(let y=112,row=0;y<H;y+=26,row++){ ctx.fillStyle=row%2?"#6b4a26":"#75512c"; ctx.fillRect(0,y,W,26);
    ctx.fillStyle="rgba(0,0,0,.25)"; ctx.fillRect(0,y,W,2); }
  ctx.fillStyle="rgba(0,0,0,.18)"; for(let x=0;x<W;x+=130) ctx.fillRect(x,112,2,H-112);
  // rug
  ctx.fillStyle="#7a2e35"; ctx.beginPath(); ctx.ellipse(W/2,H*0.44,clamp(W*0.30,230,400),clamp(H*0.16,90,140),0,0,TAU); ctx.fill();
  ctx.strokeStyle="#e8c98a"; ctx.lineWidth=4; ctx.beginPath(); ctx.ellipse(W/2,H*0.44,clamp(W*0.30,230,400)-10,clamp(H*0.16,90,140)-8,0,0,TAU); ctx.stroke();
  // stone top wall
  ctx.fillStyle="#4a4038"; ctx.fillRect(0,0,W,112);
  for(let y=0;y<112;y+=22) for(let x=((y/22)%2)*30-30;x<W;x+=60){
    ctx.fillStyle=`rgb(${88+((x*7+y*3)%20)},${76+((x*5+y)%16)},${66+((y*4)%12)})`;
    ctx.fillRect(x+2,y+2,56,18); ctx.strokeStyle="rgba(0,0,0,.4)"; ctx.strokeRect(x+2,y+2,56,18); }
  // windows (night + snow)
  for(const wx of [W*0.28,W*0.72]){ ctx.fillStyle="#0e2233"; ctx.fillRect(wx-42,18,84,76);
    ctx.fillStyle="#ffe9a8"; ctx.beginPath(); ctx.arc(wx+24,38,10,0,TAU); ctx.fill();
    ctx.fillStyle="#fff"; for(let i=0;i<8;i++){ const sx=wx-36+((i*37)%72), sy=24+((i*29+elapsed*20)%62);
      ctx.fillRect(sx,sy%76+18,2,2); }
    ctx.strokeStyle="#8a6b3a"; ctx.lineWidth=4; ctx.strokeRect(wx-42,18,84,76); ctx.beginPath(); ctx.moveTo(wx,18); ctx.lineTo(wx,94); ctx.moveTo(wx-42,56); ctx.lineTo(wx+42,56); ctx.stroke(); }
  // fireplace
  const fp=rects[3];
  ctx.fillStyle="#2e2620"; ctx.fillRect(fp.x,fp.y,fp.w,fp.h);
  ctx.fillStyle="#171008"; ctx.fillRect(fp.x+28,fp.y+14,fp.w-56,fp.h-20);
  ctx.fillStyle="#5a3a1c"; ctx.fillRect(fp.x+44,fp.y+44,fp.w-88,12);
  drawFlame(fp.x+fp.w/2,fp.y+fp.h-8,1.25,elapsed);
  ctx.fillStyle="#8a6b3a"; ctx.fillRect(fp.x-8,fp.y-4,fp.w+16,8);
  // doors
  ctx.fillStyle="#3d2a16"; ctx.fillRect(8,H*0.42-52,20,104); ctx.fillRect(W-28,H*0.42-52,20,104);
  ctx.fillStyle="#2a1c0c"; ctx.fillRect(W/2-32,H-34,64,34);
  ctx.fillStyle="#ffcf6e"; ctx.beginPath(); ctx.arc(26,H*0.42,4,0,TAU); ctx.arc(W-26,H*0.42,4,0,TAU); ctx.fill();
  // chandelier (sways)
  const sway=Math.sin(elapsed*.8)*14, cx=W/2+sway, cy=112+34+Math.sin(elapsed*.8)*3;
  ctx.strokeStyle="#2a1c0c"; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(W/2,0); ctx.lineTo(cx,cy-10); ctx.stroke();
  const glow=ctx.createRadialGradient(cx,cy,6,cx,cy,150); glow.addColorStop(0,"rgba(255,220,130,.35)"); glow.addColorStop(1,"rgba(255,220,130,0)");
  ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(cx,cy,150,0,TAU); ctx.fill();
  ctx.fillStyle="#ffdf8a"; ctx.beginPath(); ctx.ellipse(cx,cy,52,13,0,0,TAU); ctx.fill();
  for(let i=-2;i<=2;i++){ ctx.beginPath(); ctx.arc(cx+i*22,cy-8,7,0,TAU); ctx.fillStyle="#fff2b0"; ctx.fill(); }
  // sideboards + lamps
  for(const r of rects) if(r.kind==="sideboard"){ ctx.fillStyle="#4a2f16"; rr(r.x,r.y,r.w,r.h,6); ctx.fill();
    ctx.fillStyle="#6b4a26"; ctx.fillRect(r.x+6,r.y+6,r.w-12,10);
    ctx.fillStyle="#ffe9a8"; ctx.beginPath(); ctx.ellipse(r.x+r.w/2,r.y+26,16,12,0,0,TAU); ctx.fill(); }
  // plants & chairs
  for(const c of circles){ if(c.kind==="plant"){ ctx.fillStyle="#2e6b34"; ctx.beginPath(); ctx.arc(c.x,c.y,c.r,0,TAU); ctx.fill();
      ctx.fillStyle="#4a9a4a"; ctx.beginPath(); ctx.arc(c.x-7,c.y-7,c.r*.55,0,TAU); ctx.fill(); }
    else { ctx.fillStyle="#5a3a1c"; rr(c.x-13,c.y-13,26,26,5); ctx.fill(); ctx.strokeStyle="#2a1c0c"; ctx.stroke(); } }
  // table + cake
  const t=rects[0]; ctx.fillStyle="#5a3a1c"; rr(t.x,t.y,t.w,t.h,10); ctx.fill();
  ctx.fillStyle="#7a5228"; rr(t.x+8,t.y+8,t.w-16,t.h-16,7); ctx.fill();
  ctx.fillStyle="#fff"; for(const [px,py] of [[t.x+34,t.y+30],[t.x+t.w-34,t.y+30],[t.x+34,t.y+t.h-30],[t.x+t.w-34,t.y+t.h-30]]){ ctx.beginPath(); ctx.ellipse(px,py,15,10,0,0,TAU); ctx.fill(); }
  ctx.fillStyle="#3f9dff"; rr(t.x+t.w/2-26,t.y+t.h/2-16,52,32,5); ctx.fill();
  ctx.fillStyle="#fff"; rr(t.x+t.w/2-26,t.y+t.h/2-16,52,12,5); ctx.fill();
  ctx.fillStyle="#ff9dc6"; ctx.beginPath(); ctx.arc(t.x+t.w/2,t.y+t.h/2-22,5,0,TAU); ctx.fill();
}
/* ---- sprite helpers (local space: forward = -y) ---- */
function shadeGrad(x,y,r,c1,c2){ const g=ctx.createRadialGradient(x-r*.35,y-r*.4,Math.max(1,r*.12),x,y,r); g.addColorStop(0,c1); g.addColorStop(1,c2); return g; }
function ell(x,y,rx,ry){ ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,TAU); }
function outline(){ ctx.strokeStyle="rgba(12,7,2,.55)"; ctx.lineWidth=1.5; ctx.stroke(); }
function hpBarWorld(x,y,w,frac){
  ctx.fillStyle="rgba(0,0,0,.65)"; rr(x-w/2-1,y-2,w+2,6,3); ctx.fill();
  ctx.fillStyle="#3a1210"; rr(x-w/2,y-1,w,4,2); ctx.fill();
  const g=ctx.createLinearGradient(x-w/2,0,x+w/2,0); g.addColorStop(0,"#ff9d2e"); g.addColorStop(1,"#ff3b30");
  ctx.fillStyle=g; if(frac>0){ rr(x-w/2,y-1,w*clamp(frac,0,1),4,2); ctx.fill(); }
}
function drawHero(h,x,y,aim,active){
  const r=h.r, bob=Math.sin((h.walk||0))*2, step=Math.sin(h.walk||0)*5;
  ctx.fillStyle="rgba(0,0,0,.38)"; ell(x,y+r*.85,r,r*.34); ctx.fill();
  if(h.dashT>0){ ctx.strokeStyle="rgba(126,231,255,.55)"; ctx.lineWidth=3;
    for(let i=-1;i<=1;i++){ ctx.beginPath(); ctx.moveTo(x-Math.cos(aim)*r-12,y-Math.sin(aim)*r-12+i*9);
      ctx.lineTo(x-Math.cos(aim)*r-30,y-Math.sin(aim)*r-30+i*12); ctx.stroke(); } }
  ctx.save(); ctx.translate(x,y-bob); ctx.rotate(aim+Math.PI/2);
  for(const s of [-1,1]){ const ly=10+s*step*.7;
    ctx.fillStyle=h.dark; rr(s*r*.42-4,ly-2,8,11,3); ctx.fill(); outline();
    ctx.fillStyle="#1c130c"; rr(s*r*.42-5,ly+7,10,5,2); ctx.fill(); }
  ell(0,0,r*.95,r*1.05); ctx.fillStyle=shadeGrad(0,0,r,h.color,h.dark); ctx.fill(); outline();
  ctx.fillStyle=h.accent; ell(0,-2,r*.55,r*.62); ctx.fill(); outline();
  ctx.fillStyle=h.dark; ctx.fillRect(-r*.55,6,r*1.1,4);
  ctx.fillStyle="#ffd23d"; ctx.fillRect(-3,6,6,4);
  if(h.id==="stretch"){ ctx.fillStyle="#fff"; ell(0,-4,4,7); ctx.fill();
    ctx.strokeStyle="#1c5cb8"; ctx.lineWidth=2; ell(0,-4,4,7); ctx.stroke(); }
  if(h.id==="flame"){ ctx.fillStyle="#ff5b2e"; ctx.beginPath(); ctx.moveTo(0,-12); ctx.quadraticCurveTo(6,-4,4,2);
    ctx.quadraticCurveTo(0,6,-4,2); ctx.quadraticCurveTo(-6,-4,0,-12); ctx.fill(); }
  if(h.id==="shield"){ ctx.fillStyle="#0f4d3d"; ell(0,-3,9,7); ctx.fill(); outline();
    ctx.fillStyle="#7ee7ff"; ell(0,-3,3.5,3.5); ctx.fill(); }
  if(h.id==="surge"){ const pulse=1+Math.sin(elapsed*6)*.15;
    ctx.fillStyle="#e9d8ff"; ell(0,-3,6*pulse,6*pulse); ctx.fill(); ctx.fillStyle="#b388ff"; ell(0,-3,3.5,3.5); ctx.fill(); }
  for(const s of [-1,1]){ ell(s*r*.88,-3,r*.34,r*.34); ctx.fillStyle=shadeGrad(s*r*.88,-3,r*.34,h.color,h.dark); ctx.fill(); outline(); }
  ell(-r*.9,5,4.5,4.5); ctx.fillStyle=h.skin; ctx.fill(); outline();
  const reach = h.id==="stretch" ? r+16 : r+2;
  ctx.strokeStyle=h.dark; ctx.lineWidth=6; ctx.lineCap="round";
  ctx.beginPath(); ctx.moveTo(r*.85,-4); ctx.quadraticCurveTo(r*.8,-r*.7,r*.55,-reach+6); ctx.stroke();
  ctx.fillStyle=h.skin; ell(r*.55,-reach+6,4.5,4.5); ctx.fill(); outline();
  ctx.fillStyle="#22262e"; rr(r*.55-3,-reach-9,6,14,2); ctx.fill(); outline();
  ctx.fillStyle="#4a5568"; ctx.fillRect(r*.55-3,-reach-11,6,4);
  if(h.id==="flame"){ ctx.fillStyle="#c14e10"; rr(r*.55-6,-reach-4,12,10,3); ctx.fill(); outline();
    ctx.fillStyle="#ffd23d"; ctx.fillRect(r*.55-4,-reach-13,8,4); }
  if(h.id==="shield"){ ctx.fillStyle="#31404a"; rr(r*.55-6,-reach-12,12,18,3); ctx.fill(); outline();
    ctx.fillStyle="#7ee7ff"; ctx.fillRect(r*.55-5,-reach-13,10,3); }
  if(h.id==="surge"){ ctx.fillStyle="#e9d8ff"; ell(r*.55,-reach-9,3.5,3.5); ctx.fill(); }
  if(h.id==="stretch"){ ctx.strokeStyle="#dff1ff"; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(r*.85,-4); ctx.quadraticCurveTo(r*.8,-r*.7,r*.55,-reach+6); ctx.stroke(); }
  if(h.id==="flame"){ ctx.fillStyle=h.hair;
    for(const s of [-1,1]){ ctx.beginPath(); ctx.moveTo(s*5,-16); ctx.quadraticCurveTo(s*11,-4+Math.sin(elapsed*3+s)*2,s*9,12);
      ctx.quadraticCurveTo(s*4,6,s*3,-8); ctx.closePath(); ctx.fill(); } }
  ell(0,-r*.72,9.5,9.5); ctx.fillStyle=shadeGrad(0,-r*.72,9.5,h.skin,"#d9a87e"); ctx.fill(); outline();
  ctx.fillStyle="#1c130c"; ell(-3.5,-r*.72-1,1.4,1.8); ctx.fill(); ell(3.5,-r*.72-1,1.4,1.8); ctx.fill();
  if(h.id==="stretch"){ ctx.fillStyle=h.hair; ctx.beginPath(); ctx.arc(0,-r*.72-2,9.5,Math.PI,TAU); ctx.fill();
    ctx.fillStyle="#dff1ff"; ctx.fillRect(-9.5,-r*.72-4,19,3); }
  if(h.id==="flame"){ ctx.fillStyle=h.hair; ctx.beginPath(); ctx.arc(0,-r*.72-2,9.5,Math.PI*1.02,TAU*1.02); ctx.fill(); }
  if(h.id==="shield"){ ctx.fillStyle="#2b2f36"; ctx.beginPath(); ctx.arc(0,-r*.72-1,10,Math.PI,TAU); ctx.fill();
    ctx.fillStyle="#7ee7ff"; ctx.fillRect(-8,-r*.72-2,16,3); }
  if(h.id==="surge"){ ctx.fillStyle=h.hair;
    for(let i=0;i<6;i++){ const a=Math.PI+i*TAU/6; ctx.beginPath();
      ctx.moveTo(Math.cos(a)*7,-r*.72-1+Math.sin(a)*7); ctx.lineTo(Math.cos(a+Math.PI/6)*12,-r*.72-1+Math.sin(a+Math.PI/6)*12);
      ctx.lineTo(Math.cos(a+TAU/6)*7,-r*.72-1+Math.sin(a+TAU/6)*7); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle="#e9d8ff"; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(0,-r*.72,11,Math.PI*1.15,TAU*.9); ctx.stroke(); }
  ctx.restore();
  if(h.hurtT>0){ ctx.fillStyle="rgba(255,60,40,.4)"; ell(x,y-bob,r,r); ctx.fill(); }
  if(h.shieldT>0){ ctx.fillStyle="rgba(46,216,168,.14)"; ell(x,y-bob,r+12,r+12); ctx.fill();
    ctx.strokeStyle="rgba(46,216,168,.95)"; ctx.lineWidth=3; ell(x,y-bob,r+12,r+12); ctx.stroke(); }
  if(h.overT>0){ ctx.strokeStyle="rgba(179,136,255,.8)"; ctx.lineWidth=3; ctx.setLineDash([8,6]);
    ctx.lineDashOffset=-elapsed*40; ell(x,y-bob,r+8,r+8); ctx.stroke(); ctx.setLineDash([]); }
  if(active){ ctx.strokeStyle="#ffd23d"; ctx.lineWidth=2; ell(x,y-bob,r+5,r+5); ctx.stroke();
    ctx.font="900 11px Trebuchet MS"; ctx.textAlign="center";
    ctx.lineWidth=3; ctx.strokeStyle="rgba(0,0,0,.7)"; ctx.strokeText(h.name,x,y-r-14); ctx.fillStyle="#ffd23d"; ctx.fillText(h.name,x,y-r-14); }
}
function drawEnemy(e){
  const flash=e.flash>0;
  ctx.fillStyle="rgba(0,0,0,.35)"; ctx.beginPath(); ctx.ellipse(e.x,e.y+e.r*.8,e.r,e.r*.35,0,0,TAU); ctx.fill();
  if(e.isBoss){ drawBoss(e); return; }
  ctx.save(); ctx.translate(e.x,e.y); ctx.rotate((e.face||0)+Math.PI/2);
  const step=Math.sin(e.walk||0)*4;
  if(e.type==="drone"){
    const hB=Math.sin(elapsed*9)*2, rot=elapsed*14;
    ctx.strokeStyle="rgba(200,220,255,.55)"; ctx.lineWidth=2;
    for(const s of [-1,1]){ ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(s*20,-12); ctx.stroke();
      for(const o of [-1,1]){ ctx.save(); ctx.translate(s*20,-12); ctx.rotate(rot*o);
        ctx.fillStyle="#c9d2e0"; ell(0,-5,3,5); ctx.fill(); ell(0,5,3,5); ctx.fill(); ctx.restore(); } }
    ell(0,-2,15,11); ctx.fillStyle=flash?"#fff":shadeGrad(0,-2,14,e.color,"#3a4152"); ctx.fill(); outline();
    ell(0,-4,7,5.5); ctx.fillStyle=flash?"#fff":"#ff6b5e"; ctx.fill(); outline();
    ctx.fillStyle=flash?"#fff":"#ff3b30"; ell(0,-4,2.5,2.5); ctx.fill();
    ctx.strokeStyle="#3a4152"; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(0,-2); ctx.lineTo(0,-12); ctx.stroke();
    ctx.fillStyle="#3a4152"; rr(-3,-16,6,5,1); ctx.fill(); outline();
    ctx.fillStyle="#ff9d2e"; ell(0,-14,1.6,1.6); ctx.fill();
  } else if(e.type==="cultist"){
    for(const s of [-1,1]){ ctx.fillStyle="#120d1c"; rr(s*6-3,12+s*step*.6,6,9,3); ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(0,-16); ctx.quadraticCurveTo(11,-6,10,12); ctx.quadraticCurveTo(6,16,0,14);
    ctx.quadraticCurveTo(-6,16,-10,12); ctx.quadraticCurveTo(-11,-6,0,-16); ctx.closePath();
    ctx.fillStyle=flash?"#fff":shadeGrad(0,0,16,"#2c2140","#120d1c"); ctx.fill(); outline();
    ctx.fillStyle="rgba(141,255,87,.12)"; ell(0,-2,5.5,9); ctx.fill();
    ctx.fillStyle="#d8c9a8"; ell(0,-12,6.5,7); ctx.fill(); outline();
    ctx.fillStyle="#8dff57"; ell(-2.4,-12.5,1.6,2.2); ctx.fill(); ell(2.4,-12.5,1.6,2.2); ctx.fill();
    ctx.fillStyle="#120d1c"; ctx.beginPath(); ctx.arc(0,-14,7,Math.PI,TAU); ctx.fill();
    ctx.strokeStyle=flash?"#fff":"#8dff57"; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(9,2); ctx.quadraticCurveTo(14,-6,12,-14); ctx.stroke(); // staff
    ctx.fillStyle="#8dff57"; ell(12,-15,2.6,2.6); ctx.fill();
  } else if(e.type==="brute"){
    const charge=e.chargeT>0;
    for(const s of [-1,1]){ ctx.fillStyle="#2a1a0e"; rr(s*11-5,12+s*step*.7,10,11,3); ctx.fill(); outline(); }
    ell(0,0,22,23); ctx.fillStyle=flash?"#fff":shadeGrad(0,0,22,e.color,"#4a2808"); ctx.fill(); outline();
    ctx.fillStyle="#5a3a1c"; rr(-13,10,26,6,3); ctx.fill();
    ctx.fillStyle="#ff9d2e"; ell(-6,6,2,2); ctx.fill(); ell(6,6,2,2); ctx.fill();
    ell(-11,-16,5,7); ctx.fillStyle=flash?"#fff":shadeGrad(-11,-16,5,e.color,"#4a2808"); ctx.fill(); outline();
    ell(11,-16,5,7); ctx.fillStyle=flash?"#fff":shadeGrad(11,-16,5,e.color,"#4a2808"); ctx.fill(); outline();
    ctx.fillStyle="#1c130c"; ell(-14,-8,3,5); ctx.fill(); ell(14,-8,3,5); ctx.fill(); // fists
    ell(0,-16,8,7); ctx.fillStyle=flash?"#fff":shadeGrad(0,-16,8,e.color,"#4a2808"); ctx.fill(); outline();
    ctx.fillStyle=charge?"#ff2222":"#ff9d2e"; ell(-3.5,-17,2,2.4); ctx.fill(); ell(3.5,-17,2,2.4); ctx.fill();
    ctx.fillStyle="#2a1a0e"; ctx.beginPath(); ctx.moveTo(-8,-22); ctx.lineTo(0,-30); ctx.lineTo(8,-22); ctx.closePath(); ctx.fill();
    ctx.fillStyle=charge?"#ff2222":"#ff9d2e"; ell(0,-22,1.8,1.8); ctx.fill();
    if(charge){ ctx.strokeStyle="rgba(255,157,46,.5)"; ctx.lineWidth=3;
      ctx.beginPath(); ctx.moveTo(-18,0); ctx.lineTo(-32,-4); ctx.moveTo(-18,6); ctx.lineTo(-30,10); ctx.stroke(); }
  } else { // bot
    for(const s of [-1,1]){ const ly=11+s*step*.6;
      ctx.fillStyle="#3a4152"; rr(s*8-3,ly,6,8,3); ctx.fill(); outline();
      ctx.fillStyle="#22262e"; rr(s*8-4,ly+6,8,4,2); ctx.fill(); }
    ell(0,0,15,16); ctx.fillStyle=flash?"#fff":shadeGrad(0,0,15,e.color,"#3a4152"); ctx.fill(); outline();
    ctx.fillStyle="#c9d2e0"; rr(-8,5,16,5,2); ctx.fill();
    ell(-13,0,4,4); ctx.fillStyle=flash?"#fff":shadeGrad(-13,0,4,e.color,"#3a4152"); ctx.fill(); outline();
    ell(13,0,4,4); ctx.fillStyle=flash?"#fff":shadeGrad(13,0,4,e.color,"#3a4152"); ctx.fill(); outline();
    ell(0,-13,8,7); ctx.fillStyle=flash?"#fff":shadeGrad(0,-13,8,"#dbe6f5","#7d8aa0"); ctx.fill(); outline();
    ctx.fillStyle=flash?"#fff":"#ff3b30"; ell(-3,-13,1.9,1.9); ctx.fill(); ell(3,-13,1.9,1.9); ctx.fill();
    ctx.strokeStyle="#3a4152"; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(0,-20); ctx.lineTo(0,-25); ctx.stroke();
    ctx.fillStyle="#ff9d2e"; ell(0,-26,2,2); ctx.fill();
    ctx.fillStyle="#22262e"; rr(13,-8,3,10,1); ctx.fill(); // side blaster
    ctx.fillStyle=flash?"#fff":"#ff3b30"; ell(0,2,2.4,2.4); ctx.fill();
  }
  ctx.restore();
  if(e.hp<e.maxHp) hpBarWorld(e.x, e.y - e.r - 13, e.r*2, e.hp/e.maxHp);
}
function drawBoss(e){
  const sway=Math.sin(elapsed*2)*3, ph2=e.phase===2, flash=e.flash>0;
  const aura=ctx.createRadialGradient(e.x,e.y,10,e.x,e.y,90);
  aura.addColorStop(0,ph2?"rgba(255,40,30,.28)":"rgba(255,207,110,.18)"); aura.addColorStop(1,"rgba(255,207,110,0)");
  ctx.fillStyle=aura; ctx.beginPath(); ctx.arc(e.x,e.y,90,0,TAU); ctx.fill();
  ctx.fillStyle="rgba(0,0,0,.55)"; ctx.beginPath(); ctx.ellipse(e.x,e.y+42,46,13,0,0,TAU); ctx.fill();
  ctx.save(); ctx.translate(e.x,e.y+sway);
  // tattered cloak with fluttering hem
  ctx.beginPath(); ctx.moveTo(-46,42);
  for(let i=0;i<=8;i++){ const px=-46+i*11.5, py=42+Math.sin(elapsed*4+i*1.3)*3+(i%2?4:0);
    ctx.lineTo(px,py); }
  ctx.lineTo(46,42); ctx.quadraticCurveTo(50,-10,16,-52);
  ctx.quadraticCurveTo(0,-62,-16,-52); ctx.quadraticCurveTo(-50,-10,-46,42); ctx.closePath();
  ctx.fillStyle=flash?"#8a8a8a":shadeGrad(0,-6,58,"#241b36","#080510"); ctx.fill(); outline();
  // inner robe + belt + clasp
  ctx.beginPath(); ctx.moveTo(-20,42); ctx.quadraticCurveTo(-18,-10,-10,-22);
  ctx.quadraticCurveTo(0,-26,10,-22); ctx.quadraticCurveTo(18,-10,20,42); ctx.closePath();
  ctx.fillStyle=flash?"#888":"#120d1e"; ctx.fill();
  ctx.fillStyle=ph2?"#ff2222":"#ffcf6e"; ctx.fillRect(-16,-2,32,4);
  ctx.fillStyle="#ffe9a8"; ctx.beginPath(); ctx.arc(0,0,6,0,TAU); ctx.fill(); outline();
  ctx.fillStyle=ph2?"#ff2222":"#ffcf6e"; ctx.beginPath(); ctx.arc(0,0,3,0,TAU); ctx.fill();
  // long skeletal hands + staff
  ctx.strokeStyle=flash?"#fff":"#d8c9a8"; ctx.lineWidth=4; ctx.lineCap="round";
  ctx.beginPath(); ctx.moveTo(20,-10); ctx.quadraticCurveTo(30,-2,28,10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-20,-10); ctx.quadraticCurveTo(-30,-2,-28,10); ctx.stroke();
  ctx.strokeStyle=flash?"#fff":"#6b4a26"; ctx.lineWidth=5;
  ctx.beginPath(); ctx.moveTo(30,-34); ctx.lineTo(30,34); ctx.stroke();
  ctx.fillStyle=ph2?"#ff2222":"#ffcf6e"; ctx.beginPath(); ctx.arc(30,-38,7,0,TAU); ctx.fill(); outline();
  ctx.fillStyle=ph2?"#ff2222":"#fff2b0"; ctx.beginPath(); ctx.arc(30,-38,3.5,0,TAU); ctx.fill();
  // hood + face
  ctx.beginPath(); ctx.moveTo(-22,-30); ctx.quadraticCurveTo(-18,-58,0,-62);
  ctx.quadraticCurveTo(18,-58,22,-30); ctx.quadraticCurveTo(10,-40,0,-40);
  ctx.quadraticCurveTo(-10,-40,-22,-30); ctx.closePath();
  ctx.fillStyle=flash?"#888":"#170f24"; ctx.fill(); outline();
  ctx.fillStyle=flash?"#fff":"#e8dcc0"; ctx.beginPath(); ctx.ellipse(0,-36,11,13,0,0,TAU); ctx.fill(); outline();
  const glow=ph2?"#ff2222":"#ffcf6e";
  ctx.fillStyle=glow; ctx.beginPath(); ctx.ellipse(-5,-38,2.6,3.4,0,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(5,-38,2.6,3.4,0,0,TAU); ctx.fill();
  ctx.strokeStyle=flash?"#fff":"#8a7a5c"; ctx.lineWidth=1.5;
  ctx.beginPath(); ctx.moveTo(-5,-30); ctx.lineTo(-2,-28); ctx.lineTo(1,-30); ctx.lineTo(4,-28); ctx.stroke();
  ctx.fillStyle="#2a1c0c"; ctx.beginPath(); ctx.arc(0,-28,2,0,TAU); ctx.fill();
  ctx.restore();
  if(ph2){ ctx.strokeStyle="rgba(255,34,34,.5)"; ctx.lineWidth=2; ctx.setLineDash([6,6]);
    ctx.lineDashOffset=-elapsed*30; ctx.beginPath(); ctx.arc(e.x,e.y,52,0,TAU); ctx.stroke(); ctx.setLineDash([]); }
}
function drawPickup(k){
  const bob=Math.sin(k.t)*4, blink=k.life<3&&(Math.floor(elapsed*6)%2===0);
  if(blink) return;
  const glow=ctx.createRadialGradient(k.x,k.y+bob,2,k.x,k.y+bob,22);
  glow.addColorStop(0,"rgba(255,226,120,.5)"); glow.addColorStop(1,"rgba(255,226,120,0)");
  ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(k.x,k.y+bob,22,0,TAU); ctx.fill();
  ctx.fillStyle="rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(k.x,k.y+12,13,5,0,0,TAU); ctx.fill();
  if(k.kind==="cake"){ ctx.fillStyle="#e86a9c"; rr(k.x-12,k.y-6+bob,24,13,4); ctx.fill();
    ctx.fillStyle="#ff9dc6"; rr(k.x-12,k.y-9+bob,24,9,4); ctx.fill();
    ctx.fillStyle="#fff"; rr(k.x-12,k.y-12+bob,24,5,2); ctx.fill();
    ctx.fillStyle="#ff5b8a"; ctx.beginPath(); ctx.arc(k.x,k.y-15+bob,3,0,TAU); ctx.fill(); }
  else if(k.kind==="coffee"){ ctx.fillStyle="#f5f5f5"; rr(k.x-9,k.y-8+bob,18,16,4); ctx.fill();
    ctx.fillStyle="#6b3a1c"; rr(k.x-9,k.y-8+bob,18,6,3); ctx.fill();
    ctx.strokeStyle="#f5f5f5"; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(k.x+11,k.y+1+bob,4,0,TAU); ctx.stroke();
    ctx.strokeStyle="rgba(255,255,255,.7)"; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(k.x-4,k.y-13+bob); ctx.quadraticCurveTo(k.x-6,k.y-17+bob,k.x-4,k.y-21+bob);
    ctx.moveTo(k.x+4,k.y-13+bob); ctx.quadraticCurveTo(k.x+2,k.y-17+bob,k.x+4,k.y-21+bob); ctx.stroke(); }
  else { ctx.fillStyle="#e8a600"; ctx.beginPath();
    for(let i=0;i<5;i++){ const a=-Math.PI/2+i*TAU/5, a2=a+TAU/10;
      ctx.lineTo(k.x+Math.cos(a)*13,k.y+bob+Math.sin(a)*13); ctx.lineTo(k.x+Math.cos(a2)*6,k.y+bob+Math.sin(a2)*6); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle="#ffe23d"; ctx.beginPath();
    for(let i=0;i<5;i++){ const a=-Math.PI/2+i*TAU/5, a2=a+TAU/10;
      ctx.lineTo(k.x+Math.cos(a)*11,k.y+bob+Math.sin(a)*11); ctx.lineTo(k.x+Math.cos(a2)*5,k.y+bob+Math.sin(a2)*5); }
    ctx.closePath(); ctx.fill(); }
}
function draw(){
  ctx.clearRect(0,0,W,H); ctx.save();
  if(shake>0) ctx.translate(rand(-shake,shake)*.5,rand(-shake,shake)*.5);
  drawCabin();
  if(mode==="attract"){
    // family lined up, Cloaked One looming on the right — the picture, alive
    const baseY=H*0.58;
    heroes.forEach((h,i)=>{ drawHero(h,W*0.24+i*(W*0.085),baseY+Math.sin(elapsed*2+i)*3,-.4,false); });
    const bossFig={x:W*0.78,y:H*0.52,flash:0,phase:1};
    drawBoss(bossFig);
    ctx.fillStyle="rgba(255,236,200,.85)"; ctx.font="700 13px Trebuchet MS"; ctx.textAlign="center";
    ctx.fillText("THE FAMILY WAS MID-CAKE. THEN HE WALKED IN.",W*0.5,H*0.82);
    ctx.restore(); return;
  }
  for(const k of pickups) drawPickup(k);
  for(const pd of pending){
    const pulse=1+Math.sin(elapsed*14)*.15;
    ctx.strokeStyle="rgba(255,60,40,.9)"; ctx.lineWidth=3;
    ctx.beginPath(); ctx.arc(pd.x,pd.y,26*pulse,0,TAU); ctx.stroke();
    ctx.fillStyle="#ff5b4d"; ctx.font="900 22px Trebuchet MS"; ctx.textAlign="center";
    ctx.fillText("!",pd.x,pd.y+8);
    ctx.font="700 10px Trebuchet MS"; ctx.fillText(pd.label,pd.x,pd.y-34);
  }
  // inactive heroes waiting by the table
  heroes.forEach((h,i)=>{ if(i!==heroIdx&&h.downT<=0) drawHero(h,h.hx,h.hy,-Math.PI/2,false); });
  for(const e of enemies) drawEnemy(e);
  const p=cur();
  if(p&&p.downT<=0) drawHero(p,p.x,p.y,p.aim,true);
  for(const b of bullets){ ctx.strokeStyle=b.color; ctx.lineWidth=b.r*1.5; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(b.x-b.vx*.016,b.y-b.vy*.016); ctx.lineTo(b.x,b.y); ctx.stroke();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(b.x,b.y,b.r*.55,0,TAU); ctx.fill(); }
  for(const b of ebullets){ ctx.strokeStyle=b.color; ctx.lineWidth=b.r*1.5; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(b.x-b.vx*.016,b.y-b.vy*.016); ctx.lineTo(b.x,b.y); ctx.stroke();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(b.x,b.y,2,0,TAU); ctx.fill(); }
  for(const q of particles){ ctx.globalAlpha=clamp(q.life/q.max,0,1); ctx.fillStyle=q.color;
    ctx.beginPath(); ctx.arc(q.x,q.y,q.r,0,TAU); ctx.fill(); }
  ctx.globalAlpha=1;
  for(const r of rings){ ctx.strokeStyle=r.color; ctx.lineWidth=4; ctx.globalAlpha=clamp(r.life/r.maxLife,0,1);
    ctx.beginPath(); ctx.arc(r.x,r.y,r.r,0,TAU); ctx.stroke(); }
  ctx.globalAlpha=1;
  for(const b of beams){ ctx.strokeStyle=b.color; ctx.lineWidth=7; ctx.globalAlpha=clamp(b.life/.22,0,1);
    ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke(); }
  ctx.globalAlpha=1;
  ctx.textAlign="center";
  for(const t of texts){ ctx.globalAlpha=clamp(t.life,0,1); ctx.fillStyle=t.color; ctx.font="900 16px Trebuchet MS";
    ctx.fillText(t.str,t.x,t.y); }
  ctx.globalAlpha=1;
  // aim reticle
  if(mode==="playing"&&p&&p.downT<=0){ ctx.strokeStyle="#ffd23d"; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(mouse.x,mouse.y,11,0,TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mouse.x-15,mouse.y); ctx.lineTo(mouse.x+15,mouse.y);
    ctx.moveTo(mouse.x,mouse.y-15); ctx.lineTo(mouse.x,mouse.y+15); ctx.stroke(); }
  // vignette + low HP pulse
  const vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.4,W/2,H/2,Math.max(W,H)*.75);
  vg.addColorStop(0,"rgba(0,0,0,0)"); vg.addColorStop(1,"rgba(0,0,0,.45)");
  ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);
  if(p&&p.hp<HERO_DEFS[p.idx].hp*.3&&mode==="playing"){ ctx.fillStyle=`rgba(200,20,10,${.10+Math.sin(elapsed*6)*.06})`; ctx.fillRect(0,0,W,H); }
  ctx.restore();
}
let lastTs=0;
function loop(ts){
  requestAnimationFrame(loop);
  const dt=Math.min(.033,(ts-lastTs)/1000||0); lastTs=ts;
  if(mode==="playing") update(dt); else elapsed+=dt;
  draw();
}
resize();
heroes=HERO_DEFS.map(makeHero); player=heroes[0]; player.x=W/2; player.y=H*0.62;
requestAnimationFrame(loop);









