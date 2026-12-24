import * as THREE from '../vendor/three.module.js';
import { buildStations, stationAt, districtAt, bindThree, makeAsphaltTexture,
  ribbonGeometry, wallRibbonGeometry, ROAD_HALF_W } from './track.js';
import { buildWorld, buildSkywayAndHoward, buildLandmarks, buildEastLandmarks,
  buildSignsAndVegetation, updateScenery } from './scenery.js';
import { GameAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const LIVERIES = [
  { name: 'YOU · Citrus GT', color: 0xff7a1a, stripe: 0xffffff, skill: 1.0, top: 89 },
  { name: 'R. Delgado', color: 0x1464d8, stripe: 0xffffff, skill: 0.97, top: 87 },
  { name: 'M. Okafor', color: 0x1aa855, stripe: 0x111111, skill: 0.95, top: 86 },
  { name: 'K. Tanaka', color: 0xe8c81a, stripe: 0x222222, skill: 0.94, top: 85 },
  { name: 'J. Kowalski', color: 0x8a2be2, stripe: 0xffffff, skill: 0.92, top: 84 },
  { name: 'S. Whitfield', color: 0xdddddd, stripe: 0x1464d8, skill: 0.90, top: 83 },
  { name: 'D. Petrov', color: 0x333333, stripe: 0xff3333, skill: 0.88, top: 82 },
  { name: 'A. Haddad', color: 0xff2d78, stripe: 0xffffff, skill: 0.86, top: 81 },
];
function buildCar(THREE, liv, hero) {
  const grp = new THREE.Group();
  const paint = new THREE.MeshPhongMaterial({ color: liv.color, shininess: 90, specular: 0xbbbbbb });
  const dark = new THREE.MeshLambertMaterial({ color: 0x16181c });
  const glass = new THREE.MeshPhongMaterial({ color: 0x10222e, shininess: 160, specular: 0xffffff });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 4.5), paint); body.position.y = 0.55; body.castShadow = true; grp.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.34, 0.9), paint);
  nose.position.set(0, 0.46, 2.3); nose.rotation.x = -0.18; grp.add(nose);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 2.1), glass);
  cabin.position.set(0, 1.0, -0.25); grp.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 1.2), paint);
  roof.position.set(0, 1.28, -0.3); grp.add(roof);
  for (const [wx, wz] of [[-0.95, 1.45], [0.95, 1.45], [-0.95, -1.45], [0.95, -1.45]]) {
    const fender = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8), paint);
    fender.scale.set(1, 0.6, 1.15); fender.position.set(wx, 0.5, wz); grp.add(fender);
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.5), dark);
  wing.position.set(0, 1.28, -2.25); grp.add(wing);
  for (const sx of [-0.8, 0.8]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.12), dark);
    strut.position.set(sx, 1.0, -2.25); grp.add(strut);
  }
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.7), dark);
  diffuser.position.set(0, 0.3, -2.3); grp.add(diffuser);
  const brakeMat = new THREE.MeshBasicMaterial({ color: 0x550000 });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.08), brakeMat);
  tail.position.set(0, 0.72, -2.27); grp.add(tail);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff6c8 });
  for (const sx of [-0.6, 0.6]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), headMat);
    hl.position.set(sx, 0.62, 2.28); grp.add(hl);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.1), paint);
    mir.position.set(sx * 1.45, 1.05, 0.55); grp.add(mir);
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 8),
      new THREE.MeshLambertMaterial({ color: 0xaaaaaa }));
    exh.rotation.x = Math.PI / 2; exh.position.set(sx * 0.7, 0.38, -2.42); grp.add(exh);
  }
  const stripeMat = new THREE.MeshLambertMaterial({ color: liv.stripe });
  for (const sx of [-0.32, 0.32]) {
    const stp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 4.3), stripeMat);
    stp.position.set(sx, 0.83, 0); grp.add(stp);
  }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xffffff }));
  plate.position.set(0, 0.5, -2.28); plate.rotation.y = Math.PI; grp.add(plate);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffaa22, transparent: true, opacity: 0.9 });
  const flames = [];
  for (const sx of [-0.42, 0.42]) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.4, 8), flameMat);
    fl.rotation.x = Math.PI / 2; fl.position.set(sx, 0.38, -3.1); fl.visible = false;
    grp.add(fl); flames.push(fl);
  }
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.95, 1.45], [0.95, 1.45], [-0.95, -1.45], [0.95, -1.45]]) {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, dark); w.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 8),
      new THREE.MeshLambertMaterial({ color: 0xcccccc }));
    hub.rotation.z = Math.PI / 2; w.add(hub);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.36),
        new THREE.MeshLambertMaterial({ color: 0x888888 }));
      spoke.rotation.x = s * Math.PI * 2 / 5; w.add(spoke);
    }
    w.position.set(wx, 0.38, wz); grp.add(w); wheels.push(w);
  }
  if (hero) {
    const roll = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.5), dark);
    roll.position.set(0, 1.32, 0.5); grp.add(roll);
  }
  return { grp, wheels, brakeMat, flames };
}

let renderer, scene, camera, track, sunLight, ctx, audio = new GameAudio();
let cars = [], player, camMode = 0, state = 'title', raceTime = 0, countdownT = 0;
let keys = {}, touch = {}, camPos = new THREE.Vector3(), lastImpact = 0, elapsed = 0;
let physAcc = 0, contactT = 0, camShake = 0, camSnap = true;
const lookPos = new THREE.Vector3(), _lookTarget = new THREE.Vector3(), _tmpVec = new THREE.Vector3();
const PHYS_H = 1 / 120;
const MPH = 2.23694;
function init() {
  try {
    bindThree(THREE);
    track = buildStations(5);
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    $('app').appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xf0c795, 420, 4600);
    camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.1, 12000);
    scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x8a6a45, 1.15));
    sunLight = new THREE.DirectionalLight(0xffdf9e, 2.1);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    const sc = sunLight.shadow.camera; sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80;
    sc.near = 20; sc.far = 500; scene.add(sunLight); scene.add(sunLight.target);
    const asphalt = new THREE.MeshLambertMaterial({ map: makeAsphaltTexture(), side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(ribbonGeometry(track.stations, ROAD_HALF_W, 0.02, 12), asphalt));
    scene.add(new THREE.Mesh(ribbonGeometry(track.stations, ROAD_HALF_W + 2.6, -0.12, 12),
      new THREE.MeshLambertMaterial({ color: 0x777a7d, side: THREE.DoubleSide })));
    const railMat = new THREE.MeshLambertMaterial({ color: 0xc8ccd0, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(wallRibbonGeometry(track.stations, -ROAD_HALF_W - 0.5, 0.85), railMat));
    scene.add(new THREE.Mesh(wallRibbonGeometry(track.stations, ROAD_HALF_W + 0.5, 0.85), railMat));
    ctx = buildWorld(THREE, scene, track);
    buildSkywayAndHoward(THREE, scene, track, ctx);
    buildLandmarks(THREE, scene, track, ctx);
    buildEastLandmarks(THREE, scene, track, ctx);
    buildSignsAndVegetation(THREE, scene, track, ctx);
    LIVERIES.forEach((liv, i) => {
      const built = buildCar(THREE, liv, i === 0);
      scene.add(built.grp);
      cars.push({ liv, built, p: -30 - i * 16, d: [-4.5, 0, 4.5, -3, 3, 0, -4.5, 4.5][i],
        v: 0, steer: 0, latV: 0, nitro: 0.65, boostT: 0, draftT: 0, phase: i * 1.37,
        finished: false, finishTime: 0, isPlayer: i === 0, scrape: false, rpm: 0 });
    });
    player = cars[0];
    window.__TBC = { cars: () => cars, track: () => track, state: () => state };
    buildMinimap();
    $('trackLen').textContent = `${(track.length / 1000).toFixed(2)} km · 1 lap · 8 drivers`;
    bindInput();
    renderer.setAnimationLoop(tick);
  } catch (e) {
    console.error(e);
    $('error').style.display = 'block';
    $('error').textContent = `WebGL / init failed: ${e.message}`;
  }
}
function carPose(car) {
  const st = stationAt(track, car.p);
  return { st, x: st.x + st.rx * car.d, z: st.z + st.rz * car.d, y: st.y + 0.05 };
}
function placeCar(car, dt) {
  const { st, x, z, y } = carPose(car);
  const yaw = Math.atan2(st.tx, st.tz);
  // Fast exponential filter on rendered attitude only — kills residual
  // piecewise-linear kinks without lagging the (already continuous) position.
  if (car.vYaw === undefined) {
    car.vYaw = yaw; car.vPitch = st.pitch; car.vRoll = car.steer * 0.06;
  } else {
    const k = 1 - Math.exp(-dt * 22);
    let dy = yaw - car.vYaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    car.vYaw += dy * k;
    car.vPitch += (st.pitch - car.vPitch) * k;
    car.vRoll += (car.steer * 0.06 - car.vRoll) * k;
  }
  car.built.grp.position.set(x, y, z);
  car.built.grp.rotation.set(-car.vPitch, car.vYaw, car.vRoll);
  car.built.wheels.forEach((w, wi) => {
    w.rotation.x += car.v * dt * 2.6;
    if (wi < 2) w.rotation.y = car.steer * 0.35; // front wheels steer
  });
}
function cornerSpeedAt(s, top) {
  const st = stationAt(track, s);
  return Math.max(26, Math.min(top, Math.sqrt(30 / Math.max(st.curv, 0.0008))));
}


function updatePlayer(dt) {
  const p = player;
  const steerTarget = (keys.ArrowLeft || keys.KeyA || touch.left ? -1 : 0) + (keys.ArrowRight || keys.KeyD || touch.right ? 1 : 0);
  p.steer += (steerTarget - p.steer) * Math.min(1, dt * (steerTarget ? 5.5 : 7));
  const throttle = keys.ArrowUp || keys.KeyW || touch.gas;
  const braking = keys.ArrowDown || keys.KeyS || touch.brake;
  const st = stationAt(track, p.p);
  const boosting = (keys.Space || touch.boost) && p.nitro > 0.04 && throttle;
  if (boosting) { p.nitro = Math.max(0, p.nitro - dt * 0.34); p.boostT = 0.15; }
  else p.nitro = Math.min(1, p.nitro + dt * 0.055);
  const vmax = boosting ? 112 : 89;
  if (throttle) p.v += 16 * Math.max(0, 1 - (p.v / vmax) ** 2) * dt + (boosting ? 7 * dt : 0);
  if (braking) p.v -= 22 * dt;
  p.v -= Math.sin(st.pitch) * 9.81 * dt;
  if (!throttle && !braking) p.v -= Math.sign(p.v) * Math.min(Math.abs(p.v), 3.2 * dt);
  p.v -= p.v * Math.abs(p.v) * 0.00045 * dt;
  if (st.curv > 0.006 && p.v > 55) p.v *= 1 - 0.5 * dt;
  p.v = Math.max(0, Math.min(118, p.v));
  p.latV += (p.steer * (6 + p.v * 0.13) - p.latV) * Math.min(1, dt * 6);
  p.d += p.latV * dt;
  p.scrape = false;
  if (Math.abs(p.d) > ROAD_HALF_W - 1.5) {
    p.d = Math.sign(p.d) * (ROAD_HALF_W - 1.5);
    if (p.v > 20) { p.v *= 1 - 1.4 * dt; p.scrape = true; if (elapsed - lastImpact > 0.4) { audio.impact(); lastImpact = elapsed; } }
  }
  let drafting = false;
  for (const c of cars) {
    if (c === p) continue;
    const gap = c.p - p.p;
    if (gap > 6 && gap < 20 && Math.abs(c.d - p.d) < 3) { drafting = true; break; }
  }
  if (drafting) p.nitro = Math.min(1, p.nitro + dt * 0.2);
  p.drafting = drafting;
  p.p += p.v * dt;
  p.rpm = Math.min(1, (p.v / 89) * 0.85 + (throttle ? 0.15 : 0));
  p.built.flames.forEach((f) => { f.visible = p.boostT > 0; f.scale.setScalar(0.8 + Math.random() * 0.5); });
  p.boostT = Math.max(0, p.boostT - dt);
  p.built.brakeMat.color.setHex(braking ? 0xff2222 : 0x550000);
  if (p.p >= track.length && !p.finished) { p.finished = true; p.finishTime = raceTime; finishRace(); }
}
function updateAI(car, dt) {
  let target = Math.min(car.liv.top * car.liv.skill, cornerSpeedAt(car.p + car.v * 0.9 + 45, car.liv.top));
  // Match the car directly ahead instead of piling into it.
  for (const o of cars) {
    if (o === car) continue;
    const gap = o.p - car.p;
    if (gap > 0 && gap < 12 && Math.abs(o.d - car.d) < 2.2) target = Math.min(target, o.v + 1);
  }
  if (car.v < target) car.v = Math.min(target, car.v + 11 * dt);
  else car.v = Math.max(target, car.v - 18 * dt);
  car.v -= Math.sin(stationAt(track, car.p).pitch) * 9.81 * dt * 0.8;
  car.v = Math.max(0, car.v);
  let line = Math.sin(car.p * 0.0035 + car.phase) * 3.2;
  for (const o of cars) {
    if (o === car) continue;
    const gap = o.p - car.p;
    if (gap > 4 && gap < 26 && Math.abs(o.d - line) < 2.6) line = o.d > 0 ? line - 3.4 : line + 3.4;
  }
  car.d += (line - car.d) * Math.min(1, dt * 2.2);
  car.d = Math.max(-8.5, Math.min(8.5, car.d));
  let drafting = false;
  for (const o of cars) {
    if (o === car) continue;
    const gap = o.p - car.p;
    if (gap > 7 && gap < 19 && Math.abs(o.d - car.d) < 3) { drafting = true; break; }
  }
  car.draftT = drafting ? car.draftT + dt : 0;
  if (car.draftT > 1.1 && car.boostT <= 0 && car.v > 40) { car.boostT = 2.2; car.draftT = 0; }
  if (car.boostT > 0) { car.boostT -= dt; car.v = Math.min(car.liv.top * 1.18, car.v + 6 * dt); }
  car.p += car.v * dt;
  car.steer = Math.max(-1, Math.min(1, (line - car.d) * 0.4));
  car.built.flames.forEach((f) => { f.visible = car.boostT > 0; });
  if (car.p >= track.length && !car.finished) { car.finished = true; car.finishTime = raceTime; }
}


function resetRace() {
  cars.forEach((c, i) => {
    c.p = -30 - i * 16; c.d = [-4.5, 0, 4.5, -3, 3, 0, -4.5, 4.5][i];
    c.v = 0; c.steer = 0; c.latV = 0; c.nitro = 0.65; c.boostT = 0; c.draftT = 0;
    c.finished = false; c.finishTime = 0;
    c.vYaw = undefined; c.vPitch = undefined; c.vRoll = undefined; // snap visual attitude
  });
  raceTime = 0; countdownT = 3.2; state = 'countdown';
  physAcc = 0; contactT = 0; camShake = 0; camSnap = true;
  $('title').style.display = 'none'; $('results').style.display = 'none';
  $('hud').style.display = 'block'; $('countdown').style.display = 'block';
}
function startRace() {
  audio.init();
  if (state === 'title' || state === 'finished') resetRace();
}
function finishRace() {
  state = 'finished';
  const sorted = [...cars].sort((a, b) => (a.finished ? a.finishTime : 1e9) - (b.finished ? b.finishTime : 1e9));
  const pos = sorted.indexOf(player) + 1;
  const best = parseFloat(localStorage.getItem('tbc-best') || '0');
  if (!best || player.finishTime < best) localStorage.setItem('tbc-best', String(player.finishTime));
  $('resPos').textContent = `${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'} / 8`;
  $('resTime').textContent = fmtTime(player.finishTime);
  $('resBest').textContent = fmtTime(Math.min(best || Infinity, player.finishTime));
  $('resOrder').innerHTML = sorted.map((c, i) =>
    `<div class="${c.isPlayer ? 'me' : ''}">${i + 1}. ${c.liv.name} — ${c.finished ? fmtTime(c.finishTime) : 'running'}</div>`).join('');
  $('results').style.display = 'block';
  $('countdown').style.display = 'none';
  audio.beep(523, 0.15); setTimeout(() => audio.beep(659, 0.15), 160); setTimeout(() => audio.beep(784, 0.3), 320);
}
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor((t % 1) * 10))}`;
function positionOf() {
  const sorted = [...cars].sort((a, b) => b.p - a.p);
  return sorted.indexOf(player) + 1;
}
let mmPts = [];
function buildMinimap() {
  const pts = [];
  for (let s = 0; s < track.length; s += 40) { const st = stationAt(track, s); pts.push([st.x, st.z]); }
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  pts.forEach(([x, z]) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); });
  mmPts = pts.map(([x, z]) => [10 + (x - minX) / (maxX - minX) * 130, 10 + (z - minZ) / (maxZ - minZ) * 130]);
}
function drawMinimap() {
  const cv = $('minimap'), g = cv.getContext('2d');
  g.clearRect(0, 0, 150, 150);
  g.strokeStyle = '#ffd76a'; g.lineWidth = 3; g.beginPath();
  mmPts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.closePath(); g.stroke();
  for (const c of cars) {
    const f = ((c.p % track.length) + track.length) % track.length / track.length;
    const idx = Math.min(mmPts.length - 1, Math.floor(f * mmPts.length));
    const [x, y] = mmPts[idx];
    g.fillStyle = c.isPlayer ? '#fff' : `hsl(${Math.floor(c.liv.color / 0x100000)},70%,60%)`;
    g.beginPath(); g.arc(x, y, c.isPlayer ? 4.5 : 3, 0, 7); g.fill();
    if (c.isPlayer) { g.strokeStyle = '#111'; g.stroke(); }
  }
}
function updateHUD() {
  $('pos').textContent = `${positionOf()}${['st', 'nd', 'rd'][positionOf() - 1] || 'th'}`;
  $('clock').textContent = fmtTime(raceTime);
  $('district').textContent = districtAt(track, player.p);
  $('mph').textContent = Math.round(player.v * MPH);
  $('gear').textContent = player.v < 1 ? 'N' : Math.min(6, 1 + Math.floor(player.v / 15));
  $('nitroFill').style.width = `${player.nitro * 100}%`;
  $('nitroFill').style.background = player.boostT > 0 ? '#ffcf3d' : '#39c6ff';
  $('draft').style.display = player.drafting ? 'block' : 'none';
  $('scrape').style.display = player.scrape ? 'block' : 'none';
  $('contact').style.display = contactT > 0 ? 'block' : 'none';
  drawMinimap();
}


function bindInput() {
  const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
  addEventListener('keydown', (e) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'Enter') startRace();
    if (e.code === 'KeyP' && (state === 'race' || state === 'paused')) {
      state = state === 'race' ? 'paused' : 'race';
      $('pause').style.display = state === 'paused' ? 'block' : 'none';
    }
    if (e.code === 'KeyR' && state !== 'title') resetRace();
    if (e.code === 'KeyC' && state !== 'title') camMode = (camMode + 1) % 2;
    if (e.code === 'KeyB') $('musicState').textContent = audio.toggleMusic() ? 'ON' : 'OFF';
    if (e.code === 'KeyM') $('muteState').textContent = audio.toggleMute() ? 'MUTED' : 'SOUND';
    if (e.code === 'KeyF') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'race') { state = 'paused'; $('pause').style.display = 'block'; }
  });
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  $('startBtn').onclick = startRace;
  $('againBtn').onclick = () => resetRace();
  $('replayBtn').onclick = () => resetRace();
  $('camBtn').onclick = () => { camMode = (camMode + 1) % 2; };
  $('musicBtn').onclick = () => { audio.init(); $('musicState').textContent = audio.toggleMusic() ? 'ON' : 'OFF'; };
  $('muteBtn').onclick = () => { audio.init(); $('muteState').textContent = audio.toggleMute() ? 'MUTED' : 'SOUND'; };
  $('fsBtn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  $('pauseBtn').onclick = () => { if (state === 'race' || state === 'paused') { state = state === 'race' ? 'paused' : 'race'; $('pause').style.display = state === 'paused' ? 'block' : 'none'; } };
  const bindTouch = (id, key) => {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); touch[key] = true; audio.init(); });
    el.addEventListener('pointerup', () => { touch[key] = false; });
    el.addEventListener('pointerleave', () => { touch[key] = false; });
  };
  ['left', 'right', 'gas', 'brake', 'boost'].forEach((k) => bindTouch('t_' + k, k));
}
function updateCamera(dt) {
  const { st, x, z, y } = carPose(player);
  if (state === 'title') {
    const a = elapsed * 0.18;
    _tmpVec.set(x + Math.cos(a) * 11, y + 2.6, z + Math.sin(a) * 11);
    camera.position.lerp(_tmpVec, 1 - Math.exp(-dt * 3));
    camera.lookAt(x, y + 0.8, z);
    camera.fov += (62 - camera.fov) * (1 - Math.exp(-dt * 3)); camera.updateProjectionMatrix();
    return;
  }
  const dist = camMode ? 13.5 : 9.5, h = camMode ? 6.5 : 3.4;
  _tmpVec.set(x - st.tx * dist, y + h - st.pitch * dist * 0.4, z - st.tz * dist);
  if (camSnap) {
    camPos.copy(_tmpVec);
    lookPos.set(x + st.tx * 14, y + 1.6, z + st.tz * 14);
    camSnap = false;
  } else {
    camPos.lerp(_tmpVec, 1 - Math.exp(-dt * 6.5));
    _lookTarget.set(x + st.tx * 14, y + 1.6, z + st.tz * 14);
    lookPos.lerp(_lookTarget, 1 - Math.exp(-dt * 10));
  }
  camera.position.copy(camPos);
  if (camShake > 0.003) {
    camera.position.x += (Math.random() - 0.5) * camShake;
    camera.position.y += (Math.random() - 0.5) * camShake * 0.7;
    camera.position.z += (Math.random() - 0.5) * camShake;
    camShake *= Math.exp(-dt * 7);
  }
  camera.lookAt(lookPos);
  const targetFov = player.boostT > 0 ? 88 : 74;
  camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 4)); camera.updateProjectionMatrix();
}
function resolveCollisions() {
  const LIM = ROAD_HALF_W - 1.5, LEN = 5.2, WID = 2.1;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const ds = b.p - a.p;
      if (Math.abs(ds) >= LEN) continue;
      const dd = b.d - a.d;
      if (Math.abs(dd) >= WID) continue;
      // Separate laterally so cars never occupy the same space.
      const dir = dd !== 0 ? Math.sign(dd) : (i % 2 ? 1 : -1);
      const push = (WID - Math.abs(dd)) / 2;
      a.d = Math.max(-LIM, Math.min(LIM, a.d - dir * push));
      b.d = Math.max(-LIM, Math.min(LIM, b.d + dir * push));
      if (a.isPlayer) a.latV -= dir * 3;
      if (b.isPlayer) b.latV += dir * 3;
      // Rear car gives up speed, front car picks a little up (nudge feel).
      const rear = ds > 0 ? a : b, front = ds > 0 ? b : a;
      const dv = rear.v - front.v;
      if (dv > 0.5) {
        rear.v -= dv * 0.55;
        front.v += dv * 0.6;
        if ((a.isPlayer || b.isPlayer) && dv > 2.5) {
          contactT = 0.7;
          camShake = Math.min(0.5, camShake + 0.3);
          if (elapsed - lastImpact > 0.4) { audio.impact(); lastImpact = elapsed; }
        }
      }
    }
  }
}
function stepPhysics(h) {
  if (state === 'race') {
    raceTime += h;
    updatePlayer(h);
    for (const c of cars) if (!c.isPlayer) updateAI(c, h);
    resolveCollisions();
  } else if (state === 'finished') {
    for (const c of cars) if (!c.isPlayer && !c.finished) updateAI(c, h);
    resolveCollisions();
  }
}
let lastT = 0;
function tick(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016); lastT = t; elapsed += dt;
  if (state === 'countdown') {
    countdownT -= dt;
    const n = Math.ceil(countdownT);
    const label = countdownT <= 0 ? 'GO!' : String(n);
    if ($('countdown').textContent !== label) {
      $('countdown').textContent = label;
      audio.beep(countdownT <= 0 ? 880 : 440, countdownT <= 0 ? 0.35 : 0.15);
    }
    if (countdownT <= 0) { state = 'race'; setTimeout(() => { $('countdown').style.display = 'none'; }, 600); }
  }
  if (state === 'race' || state === 'finished') {
    physAcc += dt;
    let steps = 0;
    while (physAcc >= PHYS_H && steps < 10) { stepPhysics(PHYS_H); physAcc -= PHYS_H; steps++; }
    if (steps === 10) physAcc = 0; // drop backlog after a long hitch instead of spiralling
  }
  contactT = Math.max(0, contactT - dt);
  if (state !== 'paused') {
    cars.forEach((c) => placeCar(c, dt));
    updateScenery(ctx.anim, elapsed, dt);
    const pp = carPose(player);
    sunLight.position.set(pp.x + 130, pp.y + 190, pp.z + 70);
    sunLight.target.position.set(pp.x, pp.y, pp.z);
    if (state === 'race' || state === 'finished') updateHUD();
    audio.setEngine(state === 'race' ? player.rpm : 0.12, keys.ArrowUp || keys.KeyW ? 1 : 0, player.boostT > 0, player.v);
  }
  updateCamera(dt);
  renderer.render(scene, camera);
}
init();

