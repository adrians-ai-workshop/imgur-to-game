// main.js - boot, state machine, physics, AI rivals, cameras and input
// for TAMPA BAY RALLY // TURBO. Fixed-timestep simulation, rAF rendering.

import * as THREE from "../vendor/three.module.min.js";
import { buildTrack } from "./track.js";
import { buildRoad, LAT_MAX } from "./road.js";
import { buildScenery } from "./scenery.js";
import { buildCar } from "./cars.js";
import { GameAudio } from "./audio.js";
import { createHud } from "./hud.js";

const MPH = 2.23694;          // 1 m/s in mph
const V_MAX = 89;             // ~199 mph under normal full throttle
const BOOST_ADD = 23;         // boost top speed addition
const ACCEL = 9.2;
const BRAKE = 17;
const FIXED = 1 / 120;        // physics timestep
const LAPS = 1;               // the full Tampa Bay loop
// Simulation-only mode for automated testing: skips GPU rendering.
const HEADLESS = new URLSearchParams(location.search).has("headless");

const fatalEl = document.getElementById("fatal");
function fatal(msg) {
  if (!fatalEl) return;
  fatalEl.hidden = false;
  fatalEl.querySelector("pre").textContent = String(msg);
}
window.addEventListener("error", (e) => {
  if (!window.__TBR_BOOTED) fatal(e.message || e.error);
});

let renderer, scene, camera, sun, sunTarget;
let track, road, scenery, hud, audio;
let state = "ATTRACT";
let raceTime = 0, countdownT = 0, clockT = 0, acc = 0;
let camMode = 0;
let finishOrder = [];
let bestTimeMs = Number(localStorage.getItem("tbt-best") || 0) || 0;

const cars = [];
const keys = { up: 0, down: 0, left: 0, right: 0, space: 0 };
const tmpA = {}, tmpB = {}, tmpPos = {};

const ui = {};
function grabUi() {
  for (const id of [
    "title-screen", "start-btn", "countdown", "pause-screen", "resume-btn",
    "finish-screen", "restart-btn", "finish-body", "fs-btn", "app",
    "best-line",
  ]) ui[id.replace(/-/g, "_")] = document.getElementById(id);
}

function makeCars() {
  for (let i = 0; i < 8; i++) {
    const built = buildCar(i);
    scene.add(built.group);
    cars.push({
      mesh: built,
      isPlayer: i === 0,
      s: 0, lat: 0, speed: 0, headingOff: 0, latVel: 0, steer: 0,
      nitro: 50, draft: false, boosting: false, braking: false,
      lap: 0, prevP: 0, progress: 0, place: i + 1,
      finished: false, finishTime: 0, x: 0, y: 0, z: 0, yaw: 0,
      ai: i === 0 ? null : {
        pace: [0, 0.99, 1.005, 0.975, 0.995, 0.965, 0.99, 0.955][i],
        corner: [0, 1.0, 1.06, 0.94, 1.03, 0.97, 1.02, 0.92][i],
        aggro: [0, 0.7, 0.5, 0.85, 0.6, 0.9, 0.55, 0.8][i],
        latTarget: 0,
      },
    });
  }
}
// Grid: two columns staged on the Skyway approach behind the line.
// The player starts sixth of eight.
function resetGrid() {
  const startS = track.startS;
  const order = [5, 0, 1, 2, 3, 4, 6, 7];
  order.forEach((slot, carIdx) => {
    const c = cars[carIdx];
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    c.s = ((startS - 13 - row * 13) % track.length + track.length) % track.length;
    c.lat = col ? 3.4 : -3.4;
    c.speed = 0; c.headingOff = 0; c.latVel = 0; c.steer = 0;
    c.nitro = 50; c.draft = false; c.boosting = false; c.braking = false;
    // The grid sits behind the line, so the first crossing only starts lap 1.
    c.lap = -1; c.finished = false; c.finishTime = 0;
    c.progress = 0; c.place = carIdx + 1;
    if (c.ai) c.ai.latTarget = c.lat;
  });
  finishOrder = [];
  raceTime = 0;
  for (const c of cars) {
    c.prevP = raceProgress(c);
    placeCar(c);
  }
}

function raceProgress(c) {
  return ((c.s - track.startS) % track.length + track.length) % track.length;
}

function boot() {
  grabUi();
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  ui.app.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe8b98a, 600, 4600);

  camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.4, 9000);

  // Golden late-afternoon light with a bounded shadow range around the player.
  const hemi = new THREE.HemisphereLight(0xffe8c8, 0x3a4a34, 0.55);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffd9a0, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -160;
  sun.shadow.camera.right = 160;
  sun.shadow.camera.top = 160;
  sun.shadow.camera.bottom = -160;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 800;
  sun.shadow.bias = -0.0004;
  sunTarget = new THREE.Object3D();
  scene.add(sunTarget);
  sun.target = sunTarget;
  scene.add(sun);

  // Environment reflections for paint and glass (PMREM of a warm gradient).
  const envCv = document.createElement("canvas");
  envCv.width = 256; envCv.height = 128;
  const eg = envCv.getContext("2d");
  const grad = eg.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#4a7ab8");
  grad.addColorStop(0.55, "#f0b070");
  grad.addColorStop(1, "#3a4a3a");
  eg.fillStyle = grad;
  eg.fillRect(0, 0, 256, 128);
  const envTex = new THREE.CanvasTexture(envCv);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  envTex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(envTex).texture;
  pmrem.dispose();
  envTex.dispose();

  audio = new GameAudio();
  track = buildTrack();
  road = buildRoad(track, scene);
  scenery = buildScenery(scene, track, road.stubs);
  makeCars();
  hud = createHud(track);
  resetGrid();

  if (ui.best_line && bestTimeMs > 0) {
    ui.best_line.textContent = "BEST LOCAL TIME  " + hud.fmtTime(bestTimeMs);
  }

  window.addEventListener("resize", onResize);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", () => { if (state === "RACE") pauseGame(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "RACE") pauseGame();
  });
  ui.start_btn.addEventListener("click", () => { audio.ensure(); startRace(); });
  ui.resume_btn.addEventListener("click", resumeGame);
  ui.restart_btn.addEventListener("click", () => { audio.ensure(); restart(); });
  ui.fs_btn.addEventListener("click", toggleFullscreen);

  // Small hook for automated testing pages.
  window.__TBR = { cars, track, state: () => state };

  if (HEADLESS) {
    // Timer-driven loop so virtual-time test runs advance deterministically.
    setInterval(() => frame(performance.now()), 8);
  } else {
    requestAnimationFrame(frame);
  }
}
// ---------------- input ----------------
const KEYMAP = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  Space: "space",
};

function onKeyDown(e) {
  audio.ensure();
  const k = KEYMAP[e.code];
  if (k) {
    keys[k] = 1;
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  }
  switch (e.code) {
    case "Enter":
      e.preventDefault();
      if (state === "ATTRACT") startRace();
      else if (state === "FINISH") restart();
      else if (state === "PAUSED") resumeGame();
      break;
    case "KeyP":
      if (state === "RACE") pauseGame();
      else if (state === "PAUSED") resumeGame();
      break;
    case "KeyC":
      camMode = camMode === 0 ? 1 : 0;
      break;
    case "KeyR":
      if (state !== "ATTRACT") restart();
      break;
    case "KeyB": audio.toggleMusic(); break;
    case "KeyM": audio.toggleMute(); break;
    case "KeyF": toggleFullscreen(); break;
  }
}

function onKeyUp(e) {
  const k = KEYMAP[e.code];
  if (k) keys[k] = 0;
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    const pr = document.documentElement.requestFullscreen();
    if (pr && pr.catch) pr.catch(() => {});
  } else {
    const pr = document.exitFullscreen();
    if (pr && pr.catch) pr.catch(() => {});
  }
}

// ---------------- state transitions ----------------
function startRace() {
  if (state !== "ATTRACT") return;
  ui.title_screen.hidden = true;
  hud.show(true);
  state = "COUNTDOWN";
  countdownT = 0;
  lastCountStep = -1;
  ui.countdown.hidden = false;
  ui.countdown.textContent = "3";
  snapCameraBehindPlayer();
}

function pauseGame() {
  if (state !== "RACE") return;
  state = "PAUSED";
  ui.pause_screen.hidden = false;
  audio.engineOff();
}

function resumeGame() {
  if (state !== "PAUSED") return;
  ui.pause_screen.hidden = true;
  state = "RACE";
  acc = 0; // never simulate the interval that elapsed while paused
}

function restart() {
  resetGrid();
  ui.finish_screen.hidden = true;
  ui.pause_screen.hidden = true;
  ui.countdown.hidden = false;
  ui.countdown.textContent = "3";
  hud.show(true);
  state = "COUNTDOWN";
  countdownT = 0;
  lastCountStep = -1;
  acc = 0;
  snapCameraBehindPlayer();
}

let lastCountStep = -1;
function stepCountdown(dt) {
  countdownT += dt;
  if (countdownT < 3) {
    const n = 3 - Math.floor(countdownT);
    if (n !== lastCountStep) {
      lastCountStep = n;
      ui.countdown.textContent = String(n);
      audio.beep(560, 0.16, 0.32);
    }
  } else if (countdownT < 3.9) {
    if (lastCountStep !== 0) {
      lastCountStep = 0;
      ui.countdown.textContent = "GO";
      audio.beep(880, 0.4, 0.4);
    }
  } else {
    ui.countdown.hidden = true;
    lastCountStep = -1;
    state = "RACE";
    acc = 0;
  }
}

function finishPlayer(c) {
  c.finished = true;
  c.finishTime = raceTime;
  finishOrder.push(c);
  state = "FINISH";
  const place = finishOrder.length;
  const isBest = !bestTimeMs || c.finishTime * 1000 < bestTimeMs;
  if (isBest) {
    bestTimeMs = Math.round(c.finishTime * 1000);
    localStorage.setItem("tbt-best", String(bestTimeMs));
  }
  ui.finish_body.textContent = "";
  const rows = [
    ["FINAL POSITION", "P" + place + " OF 8"],
    ["RACE TIME", hud.fmtTime(c.finishTime * 1000)],
    ["BEST LOCAL", hud.fmtTime(bestTimeMs) + (isBest ? "  (NEW)" : "")],
  ];
  for (const [k, v] of rows) {
    const div = document.createElement("div");
    div.className = "result-row";
    const kk = document.createElement("span");
    kk.textContent = k;
    const vv = document.createElement("span");
    vv.textContent = v;
    div.append(kk, vv);
    ui.finish_body.append(div);
  }
  ui.finish_screen.hidden = false;
  audio.beep(660, 0.2, 0.3);
  setTimeout(() => audio.beep(880, 0.35, 0.35), 180);
}
// ---------------- simulation ----------------
function wrapDelta(d) {
  const L = track.length;
  return ((d % L) + L) % L;
}

function playerStep(c, dt) {
  const target = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  const rate = target !== 0 ? 3.4 : 6.0; // smooth ramp-up and return
  c.steer += (target - c.steer) * Math.min(1, dt * rate);
  c.braking = keys.down === 1;
  c.boosting = keys.space === 1 && c.nitro > 4 && c.speed > 8;
  if (c.boosting) c.nitro = Math.max(0, c.nitro - 26 * dt);
  else c.nitro = Math.min(100, c.nitro + (c.draft ? 15 : 2.6) * dt);

  const sm = track.sampleAt(c.s, tmpA);
  const vmax = V_MAX + (c.boosting ? BOOST_ADD : 0) + (c.draft ? 2.5 : 0);
  const grip = Math.max(0.05, 1 - Math.pow(Math.min(1, c.speed / vmax), 1.25));
  let a = keys.up * ACCEL * grip;
  if (c.boosting) a += 6.5;
  if (c.braking) a -= BRAKE;
  a -= 0.00007 * c.speed * c.speed; // drag, balanced for a ~192 mph top speed
  a -= 9.81 * sm.grade * 0.62; // gradients affect speed
  c.speed = Math.min(vmax + 2, Math.max(0, c.speed + a * dt));

  const yawRate = c.steer * 2.1 * Math.min(1.5, Math.max(0.22, 16 / (c.speed + 12)));
  c.headingOff += yawRate * dt;
  c.headingOff -= c.headingOff * Math.min(1, dt * (1.2 + c.speed * 0.028));
  c.headingOff = Math.max(-0.42, Math.min(0.42, c.headingOff));
  const latTarget = Math.sin(c.headingOff) * c.speed * 1.05;
  c.latVel += (latTarget - c.latVel) * Math.min(1, dt * 5.5);
  c.lat += c.latVel * dt;

  // Barrier contact: the jersey walls and ramp barricades stop the car.
  let scraping = false;
  if (c.lat > LAT_MAX) {
    c.lat = LAT_MAX;
    if (c.speed > 12) scraping = true;
    if (c.latVel > 5) audio.crash(0.5);
    c.speed *= 1 - 0.5 * dt;
    c.latVel = -Math.abs(c.latVel) * 0.25;
    c.headingOff *= 0.6;
  } else if (c.lat < -LAT_MAX) {
    c.lat = -LAT_MAX;
    if (c.speed > 12) scraping = true;
    if (-c.latVel > 5) audio.crash(0.5);
    c.speed *= 1 - 0.5 * dt;
    c.latVel = Math.abs(c.latVel) * 0.25;
    c.headingOff *= 0.6;
  }
  audio.setScrape(scraping && state === "RACE");

  c.s = (c.s + c.speed * dt) % track.length;
}

function nearestAhead(c, range) {
  let best = null, bestGap = range;
  for (const o of cars) {
    if (o === c) continue;
    const gap = wrapDelta(o.s - c.s);
    if (gap < bestGap && Math.abs(o.lat - c.lat) < 3.2) {
      bestGap = gap;
      best = { car: o, gap };
    }
  }
  return best;
}
function aiStep(c, dt) {
  if (c.finished) {
    c.speed = Math.max(0, c.speed - 7 * dt);
    c.s = (c.s + c.speed * dt) % track.length;
    c.braking = c.speed > 1;
    return;
  }
  const look = Math.min(300, Math.max(70, c.speed * 2.4));
  let kMax = 0;
  for (let d = 20; d < look; d += 24) {
    const k = Math.abs(track.sampleAt(c.s + d, tmpA).curv);
    if (k > kMax) kMax = k;
  }
  const pace = V_MAX * c.ai.pace;
  const vCorner = kMax > 1e-5 ? Math.sqrt((11.5 * c.ai.corner) / kMax) : 999;
  let vTarget = Math.min(pace, vCorner);

  const ahead = nearestAhead(c, 60);
  if (ahead && ahead.car.speed < c.speed + 2 && ahead.gap < 45) {
    // Attempt a pass on the roomier side, otherwise sit in and draft.
    const room = ahead.car.lat > 0 ? -1 : 1;
    c.ai.latTarget = Math.max(-4.8, Math.min(4.8, ahead.car.lat + room * 4.6));
    if (ahead.gap > 14) vTarget = Math.min(vTarget, ahead.car.speed + 0.8);
    else vTarget = pace;
  } else {
    const kA = track.sampleAt(c.s + 70, tmpA).curv;
    c.ai.latTarget = Math.max(-3.6, Math.min(3.6, -Math.sign(kA) * Math.min(3.4, Math.abs(kA) * 950)));
    if (ahead && ahead.gap < 30) c.ai.latTarget = ahead.car.lat * 0.7;
  }

  c.boosting = kMax < 0.0016 && c.nitro > 30 && c.speed > 42 && c.ai.aggro > 0.45;
  if (c.boosting) c.nitro = Math.max(0, c.nitro - 24 * dt);
  else c.nitro = Math.min(100, c.nitro + (c.draft ? 14 : 2.2) * dt);

  const vmax = pace + (c.boosting ? BOOST_ADD * 0.85 : 0) + (c.draft ? 2.2 : 0);
  const grade = track.sampleAt(c.s, tmpA).grade;
  const a = Math.max(-BRAKE, Math.min(ACCEL * 0.95 * c.ai.pace, (vTarget - c.speed) * 1.9)) - 9.81 * grade * 0.5;
  c.speed = Math.max(0, Math.min(vmax, c.speed + a * dt));
  c.braking = vTarget < c.speed - 3;

  const dLat = c.ai.latTarget - c.lat;
  c.lat += Math.max(-3.6 * dt, Math.min(3.6 * dt, dLat));
  c.lat = Math.max(-5.4, Math.min(5.4, c.lat));
  c.headingOff = Math.max(-0.2, Math.min(0.2, dLat * 0.14));
  c.steer = Math.max(-1, Math.min(1, dLat * 0.5));
  c.s = (c.s + c.speed * dt) % track.length;
}

function drafts() {
  for (const c of cars) {
    c.draft = false;
    for (const o of cars) {
      if (o === c) continue;
      const gap = wrapDelta(o.s - c.s);
      if (gap > 3 && gap < 30 && Math.abs(o.lat - c.lat) < 2.6) {
        c.draft = true;
        break;
      }
    }
  }
}

function collisions() {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const gap = wrapDelta(b.s - a.s);
      const g2 = Math.min(gap, track.length - gap);
      if (g2 > 4.6) continue;
      const dLat = b.lat - a.lat;
      if (Math.abs(dLat) > 2.1) continue;
      const push = (2.1 - Math.abs(dLat)) * 0.5 + 0.02;
      const sgn = dLat >= 0 ? 1 : -1;
      if (gap < track.length / 2) {
        a.lat -= sgn * push; b.lat += sgn * push;
        a.speed *= 0.988; b.speed += 0.4;
        a.latVel -= sgn * 1.2; b.latVel += sgn * 1.2;
      } else {
        b.lat -= sgn * push; a.lat += sgn * push;
        b.speed *= 0.988; a.speed += 0.4;
        b.latVel -= sgn * 1.2; a.latVel += sgn * 1.2;
      }
      const rel = Math.abs(a.speed - b.speed);
      if (rel > 7 && (a.isPlayer || b.isPlayer)) audio.crash(Math.min(1, rel / 18));
    }
  }
}

function progressAndPlaces() {
  const L = track.length;
  for (const c of cars) {
    const p = raceProgress(c);
    if (p < c.prevP - L * 0.5 && !c.finished) {
      c.lap++;
      if (c.lap >= LAPS) {
        if (c.isPlayer) finishPlayer(c);
        else {
          c.finished = true;
          c.finishTime = raceTime;
          finishOrder.push(c);
        }
      }
    }
    c.prevP = p;
    c.progress = c.lap * L + p;
  }
  const order = cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((c, i) => { c.place = i + 1; });
}

function stepPhysics(dt) {
  playerStep(cars[0], dt);
  for (let i = 1; i < cars.length; i++) aiStep(cars[i], dt);
  drafts();
  collisions();
  progressAndPlaces();
}
// ---------------- placement and cameras ----------------
function placeCar(c) {
  const p = track.posAt(c.s, c.lat, tmpPos);
  c.x = p.x; c.y = p.y; c.z = p.z;
  const heading = Math.atan2(p.tx, p.tz);
  // headingOff > 0 is a right turn; in this right-handed world (+z north,
  // driver's right = (-tz, tx)) a right turn DECREASES the visual angle.
  c.yaw = heading - c.headingOff;
  const g = c.mesh.group;
  g.rotation.order = "YXZ";
  g.position.set(c.x, c.y + 0.02, c.z);
  g.rotation.set(-Math.atan(p.grade) * 0.9, c.yaw, 0);
}

const lookTarget = new THREE.Vector3();

function snapCameraBehindPlayer() {
  const p = cars[0];
  camera.position.set(
    p.x - Math.sin(p.yaw) * 9.6,
    p.y + 3.15,
    p.z - Math.cos(p.yaw) * 9.6,
  );
  lookTarget.set(p.x + Math.sin(p.yaw) * 24, p.y + 1.7, p.z + Math.cos(p.yaw) * 24);
  camera.lookAt(lookTarget);
  camera.fov = 68;
  camera.updateProjectionMatrix();
}

function updateCamera(dt) {
  const p = cars[0];
  const low = camMode === 0;
  const dist = low ? 9.6 : 15.5;
  const height = low ? 3.15 : 7.6;
  const cx = p.x - Math.sin(p.yaw) * dist;
  const cz = p.z - Math.cos(p.yaw) * dist;
  const cy = p.y + height;
  const k = 1 - Math.exp(-dt * (low ? 6.5 : 5.0));
  camera.position.x += (cx - camera.position.x) * k;
  camera.position.z += (cz - camera.position.z) * k;
  camera.position.y += (cy - camera.position.y) * k * 0.85;
  // Look ahead into turns; horizon stays stable (world up).
  const la = track.sampleAt(p.s + 26 + p.speed * 0.45, tmpA);
  const kl = Math.min(1, dt * 5);
  lookTarget.x += (la.x - lookTarget.x) * kl;
  lookTarget.y += (la.y + (low ? 1.7 : 2.4) - lookTarget.y) * kl;
  lookTarget.z += (la.z - lookTarget.z) * kl;
  camera.lookAt(lookTarget);
  // Never clip through the deck or walls.
  const rp = track.sampleAt(p.s, tmpB);
  if (camera.position.y < rp.y + 1.15) camera.position.y = rp.y + 1.15;
  const targetFov = 68 + (p.boosting ? 9 : 0) + (p.speed / V_MAX) * 4;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
}

function updateAttractCamera(dt) {
  const p = cars[0];
  const a = clockT * 0.14 + 0.7;
  camera.position.set(
    p.x + Math.cos(a) * 11.5,
    p.y + 2.7 + Math.sin(clockT * 0.5) * 0.35,
    p.z + Math.sin(a) * 11.5,
  );
  camera.lookAt(p.x, p.y + 1.15, p.z);
  camera.fov += (55 - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();
}

// ---------------- frame loop ----------------
let lastT = 0;
let lastGear = -1;

function frame(nowMs) {
  if (!HEADLESS) requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = lastT ? now - lastT : 0.016;
  lastT = now;
  dt = Math.min(dt, HEADLESS ? 0.3 : 0.05); // never simulate a whole missing interval
  clockT += dt;

  if (state === "COUNTDOWN") stepCountdown(dt);
  if (state === "RACE") {
    raceTime += dt;
    acc = Math.min(acc + dt, 0.25);
    while (acc >= FIXED) {
      stepPhysics(FIXED);
      acc -= FIXED;
    }
  }

  for (const c of cars) {
    placeCar(c);
    c.mesh.update(dt, c.speed, c.steer, c.braking, c.boosting, clockT);
  }
  scenery.update(clockT, dt);

  // Sun and shadows follow the player within a bounded range.
  const p0 = cars[0];
  sun.position.set(p0.x - 260, p0.y + 330, p0.z - 180);
  sunTarget.position.set(p0.x, p0.y, p0.z);

  if (state === "ATTRACT") updateAttractCamera(dt);
  else updateCamera(dt);

  if (state === "RACE" || state === "COUNTDOWN") {
    const p = cars[0];
    const span = V_MAX + BOOST_ADD;
    const gear = Math.min(5, Math.floor((p.speed / span) * 6));
    const gearFrac = Math.max(0.05, (p.speed / span) * 6 - gear);
    audio.setEngine(p.speed / V_MAX, state === "RACE" && keys.up ? 1 : 0.18, p.boosting, gearFrac);
    if (state === "RACE" && gear !== lastGear && gear > 0 && p.speed > 5) audio.shiftBlip();
    lastGear = gear;
  }

  if (state !== "ATTRACT") {
    const p = cars[0];
    const seg = track.sampleAt(p.s, tmpB).seg;
    const span = V_MAX + BOOST_ADD;
    hud.update({
      pos: p.place,
      total: cars.length,
      timeMs: p.finished ? p.finishTime * 1000 : raceTime * 1000,
      district: seg.district,
      road: seg.road,
      mph: p.speed * MPH,
      gear: p.speed < 0.5 ? 0 : Math.min(6, 1 + Math.floor((p.speed / span) * 6)),
      nitro01: p.nitro / 100,
      boosting: p.boosting,
      draft: p.draft,
      cars: cars.map((c, i) => ({ x: c.x, z: c.z, liv: i, player: c.isPlayer })),
    });
  }

  if (!HEADLESS) renderer.render(scene, camera);
  window.__TBR_BOOTED = true;
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
}

try {
  boot();
} catch (err) {
  console.error(err);
  fatal((err && err.message) || err);
}