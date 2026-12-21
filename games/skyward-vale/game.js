/* ============================================================
   SKYWARD VALE — an anime gliding tale (v2: speed & forest pass)
   Canvas 2D pseudo-3D endless valley runner.
   ============================================================ */
"use strict";

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");

const hud = document.getElementById("hud");
const heartsEl = document.getElementById("hearts");
const comboEl = document.getElementById("combo");
const scoreEl = document.getElementById("score");
const distanceEl = document.getElementById("distance");
const speedEl = document.getElementById("speed");
const boostFillEl = document.getElementById("boost-fill");
const attractEl = document.getElementById("attract");
const gameoverEl = document.getElementById("gameover");
const pausedEl = document.getElementById("paused");
const startBtn = document.getElementById("start-button");
const retryBtn = document.getElementById("retry-button");
const finalScoreEl = document.getElementById("final-score");
const finalDistanceEl = document.getElementById("final-distance");
const bestScoreEl = document.getElementById("best-score");

/* ---------- viewport ---------- */
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener("resize", resize);
resize();

/* ---------- small utilities ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// deterministic pseudo-random per numeric key
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/* ============================================================
   AUDIO — everything synthesized with Web Audio
   ============================================================ */
const Sound = {
  ctx: null,
  windGain: null,
  windFilter: null,
  boostOsc: null,
  boostGain: null,
  started: false,
  init() {
    if (this.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // wind: looped filtered noise
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 400;
    this.windFilter.Q.value = 0.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    src.connect(this.windFilter).connect(this.windGain).connect(this.ctx.destination);
    src.start();
    // boost: low engine-ish hum, silent until boosting
    this.boostOsc = this.ctx.createOscillator();
    this.boostOsc.type = "sawtooth";
    this.boostOsc.frequency.value = 70;
    const boostFilter = this.ctx.createBiquadFilter();
    boostFilter.type = "lowpass";
    boostFilter.frequency.value = 320;
    this.boostGain = this.ctx.createGain();
    this.boostGain.gain.value = 0;
    this.boostOsc.connect(boostFilter).connect(this.boostGain).connect(this.ctx.destination);
    this.boostOsc.start();
    this.started = true;
  },
  resume() { if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); },
  wind(speedNorm, boosting) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const g = 0.035 + speedNorm * 0.11 + (boosting ? 0.05 : 0);
    this.windGain.gain.setTargetAtTime(g, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(280 + speedNorm * 1100 + (boosting ? 500 : 0), t, 0.15);
    this.boostGain.gain.setTargetAtTime(boosting ? 0.07 : 0, t, 0.08);
    this.boostOsc.frequency.setTargetAtTime(boosting ? 95 : 70, t, 0.1);
  },
  tone(freq, dur, type, vol, when) {
    if (!this.started) return;
    const t = this.ctx.currentTime + (when || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  },
  chime(combo) {
    const base = 660 * Math.pow(1.06, Math.min(combo, 12));
    this.tone(base, 0.3, "sine", 0.14);
    this.tone(base * 1.5, 0.36, "sine", 0.09, 0.05);
  },
  seed() { this.tone(1174, 0.16, "triangle", 0.11); this.tone(1568, 0.2, "triangle", 0.08, 0.05); },
  hit() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(50, t + 0.3);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  },
  startFanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, "triangle", 0.12, i * 0.09));
  },
  fall() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, "sine", 0.12, i * 0.14));
  }
};

/* ============================================================
   GAME STATE
   ============================================================ */
const STATE = { ATTRACT: 0, PLAYING: 1, GAMEOVER: 2, PAUSED: 3 };

const game = {
  state: STATE.ATTRACT,
  time: 0,
  runTime: 0,
  z: 0,
  speed: 30,
  baseSpeed: 40,        // gentle cruise; rises each cycle
  minSpeed: 30,         // full stall when climbing hard
  maxSpeed: 150,        // dive + boost ceiling
  boost: 1,             // boost meter 0..1
  boosting: false,
  fov: 1,               // camera zoom-out factor when fast
  score: 0,
  styleAcc: 0,          // fractional style points from line-riding flight
  onLine: false,        // hugging the course line right now
  phase: 0,             // 0 = tree course, 1 = open sky
  cycle: 0,             // completed tree/open cycles; raises speed & bird threat
  phaseStartZ: 0,
  forestFade: 1,        // 1 = forest walls fully in, 0 = open sky
  plummeting: false,    // fatal hit: falling out of the sky
  plummetT: 0,
  combo: 0,
  hearts: 3,
  invuln: 0,
  shake: 0,
  cam: { roll: 0, pitch: 0 }, // wingsuit camera dynamics
  best: Number(localStorage.getItem("skyward-vale-best") || 0),
  attractT: 0
};

const toasts = [];
function addToast(text) {
  toasts.push({ text, t: 0 });
  if (toasts.length > 4) toasts.shift();
}

const player = {
  x: 0,          // lateral, -1..1 across the valley
  y: 0.45,       // altitude 0..1 (0 = treetops, 1 = cloud line)
  vx: 0,
  vy: 0,
  roll: 0,       // visual banking
  scarf: 0       // scarf flutter phase
};

/* ---------- world generation ---------- */
const RIVER_PERIOD = 260;

function riverCenter(z) {
  return Math.sin(z / RIVER_PERIOD) * 0.55 + Math.sin(z / (RIVER_PERIOD * 0.37) + 2) * 0.18;
}

const entities = [];      // rings, seeds, birds
const courseTrees = [];   // phase-0 slalom trees hugging the course line
let nextSpawnZ = 60;
let nextBirdZ = 110;

const PHASE_LEN = 520;    // metres per phase

// the winding racing line both phases follow; it tightens each cycle
function courseCenter(z) {
  const amp = Math.min(1, 0.55 + game.cycle * 0.12);
  return clamp(
    (Math.sin(z / 170) * 0.5 + Math.sin(z / 63 + 1.7) * 0.3 + Math.sin(z / 29 + 4) * 0.2) * amp,
    -0.95, 0.95
  );
}

function spawnAhead() {
  // course content: slalom trees in phase 0, ring chain in phase 1
  while (nextSpawnZ < game.z + 240) {
    const z = nextSpawnZ;
    const r = hash(Math.floor(z * 3.7));
    if (game.phase === 0) {
      // the path corridor is always clear — trees only flank it
      const c = courseCenter(z);
      const side = r < 0.5 ? -1 : 1;
      const vr1 = hash(z * 2.3);
      courseTrees.push({
        z,
        lane: clamp(c + side * (0.55 + r * 0.55), -1.35, 1.35),
        h: 3.4 + hash(z * 1.7) * 2.6,
        variety: vr1 < 0.5 ? 0 : vr1 < 0.8 ? 1 : 2,
        seed: z * 0.77,
        hit: false
      });
      // companion tree on the opposite side — also outside the corridor;
      // later cycles pack the flanks tighter
      if (hash(z * 5.1) < 0.4 + Math.min(0.4, game.cycle * 0.1)) {
        const vr2 = hash(z * 4.7);
        courseTrees.push({
          z: z + 6,
          lane: clamp(c - side * (0.6 + hash(z * 3.3) * 0.5), -1.35, 1.35),
          h: 3 + hash(z * 1.9) * 2.4,
          variety: vr2 < 0.5 ? 0 : vr2 < 0.8 ? 1 : 2,
          seed: z * 1.31,
          hit: false
        });
      }
      // seeds trace the ideal line as guidance
      if (r > 0.6) {
        entities.push({
          kind: "seed", z: z + 4, lane: clamp(c, -1, 1),
          alt: 0.35 + hash(z * 6.1) * 0.15, taken: false
        });
      }
      nextSpawnZ += 12 + r * 7;
    } else {
      // ring chain marks the flight path through open sky
      entities.push({ kind: "ring", z, lane: courseCenter(z), alt: 0.42, taken: false });
      if (r > 0.55) {
        entities.push({
          kind: "seed", z: z + 12, lane: clamp(courseCenter(z + 12), -1, 1),
          alt: 0.35 + hash(z * 6.1) * 0.15, taken: false
        });
      }
      nextSpawnZ += 30 + r * 10;
    }
  }
  // birds: few & slow at first, denser hungrier flocks each cycle
  while (nextBirdZ < game.z + 240) {
    const r = hash(Math.floor(nextBirdZ * 7.7));
    entities.push({
      kind: "birds",
      z: nextBirdZ,
      lane: courseCenter(nextBirdZ) + (r - 0.5) * 1.2,
      taken: false,
      phase: r * TAU,
      drift: (r < 0.5 ? -1 : 1) * (0.05 + game.cycle * 0.035),
      homing: Math.min(0.55, 0.06 + game.cycle * 0.1)
    });
    nextBirdZ += Math.max(45, 150 - game.cycle * 22) + r * 40;
  }
  // prune behind the camera
  while (entities.length && entities[0].z < game.z - 14) entities.shift();
  while (courseTrees.length && courseTrees[0].z < game.z - 10) courseTrees.shift();
}

// phase transition: HP fully replenished, cycles raise the stakes
function toPhase(p) {
  game.phase = p;
  game.phaseStartZ = game.z;
  game.hearts = 3;
  game.invuln = Math.max(game.invuln, 1.2);
  game.combo = 0;
  updateHud();
  if (p === 1) {
    addToast("OPEN SKIES — RINGS MARK THE PATH");
    Sound.startFanfare();
  } else {
    game.cycle += 1;
    game.baseSpeed = Math.min(88, 40 + game.cycle * 7);
    addToast(`CYCLE ${game.cycle + 1} — TREE COURSE · HP RESTORED`);
    Sound.chime(4);
  }
}

function resetRun() {
  game.runTime = 0;
  game.z = 0;
  game.cycle = 0;
  game.baseSpeed = 40;
  game.speed = game.baseSpeed;
  game.boost = 1;
  game.boosting = false;
  game.fov = 1;
  game.score = 0;
  game.styleAcc = 0;
  game.onLine = false;
  game.phase = 0;
  game.phaseStartZ = 0;
  game.forestFade = 1;
  game.plummeting = false;
  game.plummetT = 0;
  game.combo = 0;
  game.hearts = 3;
  game.invuln = 0;
  game.shake = 0;
  game.cam.roll = 0;
  game.cam.pitch = 0;
  toasts.length = 0;
  player.x = 0;
  player.y = 0.45;
  player.vx = 0;
  player.vy = 0;
  player.roll = 0;
  entities.length = 0;
  courseTrees.length = 0;
  nextSpawnZ = 60;
  nextBirdZ = 110;
  updateHud();
}

/* ---------- input ---------- */
const keys = Object.create(null);
let pointerActive = false;
let pointerX = 0, pointerY = 0;

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  if (k === "enter" || k === " ") {
    if (game.state === STATE.ATTRACT || game.state === STATE.GAMEOVER) { startGame(); return; }
  }
  if (k === "p" && (game.state === STATE.PLAYING || game.state === STATE.PAUSED)) togglePause();
});
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });

canvas.addEventListener("pointerdown", (e) => {
  Sound.init(); Sound.resume();
  if (game.state === STATE.ATTRACT || game.state === STATE.GAMEOVER) { startGame(); return; }
  if (game.state === STATE.PAUSED) { togglePause(); return; }
  pointerActive = true;
  pointerX = e.clientX; pointerY = e.clientY;
});
canvas.addEventListener("pointermove", (e) => {
  if (!pointerActive) return;
  pointerX = e.clientX; pointerY = e.clientY;
});
window.addEventListener("pointerup", () => { pointerActive = false; });
// double-tap touch = boost burst (mobile fallback for Shift)
let lastTap = 0;
canvas.addEventListener("pointerdown", () => {
  const now = performance.now();
  if (now - lastTap < 280) keys["shift"] = true;
  else setTimeout(() => { keys["shift"] = false; }, 300);
  lastTap = now;
});

startBtn.addEventListener("click", () => { Sound.init(); Sound.resume(); startGame(); });
retryBtn.addEventListener("click", () => { Sound.init(); Sound.resume(); startGame(); });
pausedEl.addEventListener("click", () => togglePause());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game.state === STATE.PLAYING) togglePause();
});

function startGame() {
  resetRun();
  game.state = STATE.PLAYING;
  attractEl.classList.add("hidden");
  gameoverEl.classList.add("hidden");
  pausedEl.classList.add("hidden");
  hud.classList.remove("hidden");
  hud.setAttribute("aria-hidden", "false");
  Sound.startFanfare();
}

function togglePause() {
  if (game.state === STATE.PLAYING) {
    game.state = STATE.PAUSED;
    pausedEl.classList.remove("hidden");
  } else if (game.state === STATE.PAUSED) {
    game.state = STATE.PLAYING;
    pausedEl.classList.add("hidden");
  }
}

function endGame() {
  game.state = STATE.GAMEOVER;
  if (game.score > game.best) {
    game.best = game.score;
    localStorage.setItem("skyward-vale-best", String(game.best));
  }
  finalScoreEl.textContent = String(game.score);
  finalDistanceEl.textContent = `${Math.floor(game.z)} m`;
  bestScoreEl.textContent = String(game.best);
  hud.classList.add("hidden");
  hud.setAttribute("aria-hidden", "true");
  gameoverEl.classList.remove("hidden");
  Sound.fall();
}

function damage(knock) {
  if (game.invuln > 0 || game.plummeting) return;
  game.hearts -= 1;
  game.combo = 0;
  game.invuln = 1.6;
  game.shake = 1;
  game.speed *= 0.55; // impacts bleed speed
  if (knock) player.vx += knock; // shoved off the course line
  Sound.hit();
  updateHud();
  if (game.hearts <= 0) {
    // wings give out — plummet out of the sky
    game.plummeting = true;
    game.plummetT = 0;
    addToast("WINGS GIVE OUT — PLUMMETING!");
  }
}

function updateHud() {
  let heartsHtml = "";
  for (let i = 0; i < 3; i += 1) {
    heartsHtml += `<span class="${i < game.hearts ? "" : "lost"}">&#10084;</span>`;
  }
  heartsEl.innerHTML = heartsHtml;
  comboEl.textContent = game.combo > 1 ? `COMBO x${game.combo}` : "";
  scoreEl.textContent = String(game.score);
  distanceEl.textContent = `${Math.floor(game.z)} m`;
  boostFillEl.style.width = `${Math.round(game.boost * 100)}%`;
  speedEl.textContent = `${Math.round(game.speed * 4.2)} km/h`;
  boostFillEl.classList.toggle("hot", game.boosting);
  const banner = document.getElementById("phase-banner");
  if (banner) {
    const label = game.phase === 0
      ? `TREE COURSE · CYCLE ${game.cycle + 1}`
      : "OPEN SKIES · RINGS MARK THE PATH";
    if (banner.textContent !== label) banner.textContent = label;
  }
}

/* ============================================================
   UPDATE — energy model: dive to gain speed, climb to shed it
   ============================================================ */
function update(dt) {
  game.time += dt;
  if (game.state === STATE.PAUSED) return;

  const attract = game.state === STATE.ATTRACT;
  if (!attract) game.runTime += dt;

  // ---- steering input ----
  let ax = 0, ay = 0;
  if (attract) {
    const t = game.attractT;
    game.attractT += dt;
    const targetX = courseCenter(game.z + 40);
    player.x = lerp(player.x, targetX, 3 * dt);
    player.y = 0.42 + Math.sin(t * 0.5) * 0.1;
    player.roll = lerp(player.roll, (targetX - player.x) * 5, 8 * dt);
    ax = 0; ay = 0;
  } else if (game.plummeting) {
    // wings shredded — the character tumbles toward the ground
    game.plummetT += dt;
    player.roll += dt * 9;
    player.y = Math.max(0.03, player.y - (0.15 + game.plummetT * 0.9) * dt);
    player.x = clamp(player.x + player.vx * dt * 0.3, -1.15, 1.15);
    game.speed = Math.max(game.minSpeed, game.speed - 30 * dt);
    game.z += game.speed * dt;
    if (game.plummetT > 1.7) endGame();
    return;
  } else {
    if (keys["arrowleft"] || keys["a"]) ax -= 1;
    if (keys["arrowright"] || keys["d"]) ax += 1;
    if (keys["arrowup"] || keys["w"]) ay += 1;
    if (keys["arrowdown"] || keys["s"]) ay -= 1;
    if (pointerActive) {
      const relX = clamp((pointerX / W - 0.5) * 2.6, -1, 1);
      ax = clamp((relX - player.x) * 4, -1, 1);
      const targetY = clamp(1 - pointerY / H, 0.05, 0.95);
      ay = clamp((targetY - player.y) * 5, -1, 1);
    }
  }

  // ---- boost ----
  const wantBoost = !attract && (keys["shift"] || keys[" "]) && game.boost > 0.02;
  game.boosting = wantBoost;
  if (game.boosting) {
    game.boost = Math.max(0, game.boost - dt * 0.45);
  } else if (!attract) {
    game.boost = Math.min(1, game.boost + dt * 0.03); // slow trickle recharge
  }

  // ---- speed: energy model ----
  let target;
  if (attract) {
    target = 46;
  } else {
    target = game.baseSpeed + game.z * 0.002;              // very gentle ramp; cycles do the work
    target += -ay * 30;                                      // dive accelerates, climb decelerates
    target += Math.abs(ax) * -6;                             // hard turns scrub a little speed
    if (game.boosting) target += 55;                         // boost surge
    target = clamp(target, game.minSpeed, game.maxSpeed);
  }
  // fast surge when boosting, softer recovery otherwise
  const responsiveness = (game.boosting && target > game.speed) ? 4.5 : 1.6;
  game.speed = lerp(game.speed, target, 1 - Math.pow(0.001, dt * responsiveness));
  game.z += game.speed * dt;

  // camera FOV opens up with speed
  const speedNorm = clamp((game.speed - game.minSpeed) / (game.maxSpeed - game.minSpeed), 0, 1);
  game.fov = lerp(game.fov, 1 + speedNorm * 0.28 + (game.boosting ? 0.12 : 0), 4 * dt);

  // ---- wingsuit camera: banking roll + dive pitch + airframe buzz ----
  game.cam.roll = lerp(game.cam.roll, player.roll * 0.65, 6 * dt);
  game.cam.pitch = lerp(game.cam.pitch, clamp(player.vy * 20, -34, 34), 5 * dt);

  // ---- toast timers ----
  for (let i = toasts.length - 1; i >= 0; i -= 1) {
    toasts[i].t += dt * 0.9;
    if (toasts[i].t >= 1) toasts.splice(i, 1);
  }

  // ---- movement (snappy, with glide inertia) ----
  if (!attract) {
    const lateralPower = 3.4;   // stronger acceleration for faster response
    const liftPower = 2.6;
    player.vx = lerp(player.vx, ax * lateralPower, 10 * dt);
    player.vy = lerp(player.vy, ay * liftPower, 10 * dt);
    player.x = clamp(player.x + player.vx * dt * (0.8 + speedNorm * 0.6), -1.15, 1.15);
    player.y = clamp(player.y + player.vy * dt * (0.8 + speedNorm * 0.5), 0.05, 0.96);
    // glide sink: gentle when cruising, stronger when slow
    const sink = 0.22 + (1 - speedNorm) * 0.5;
    player.y = clamp(player.y - sink * dt * 0.4, 0.05, 0.96);
    player.roll = lerp(player.roll, player.vx * 0.6, 9 * dt);
  }
  player.scarf += dt * (6 + speedNorm * 14);

  if (game.invuln > 0) game.invuln -= dt;
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 2.2);

  spawnAhead();

  // ---- phase transitions: trees ⇄ open sky, HP refilled each time ----
  if (game.state === STATE.PLAYING && !game.plummeting) {
    const intoPhase = game.z - game.phaseStartZ;
    if (intoPhase >= PHASE_LEN) toPhase(game.phase === 0 ? 1 : 0);
  }
  // forest walls recede during open sky
  const wantForest = game.phase === 0 ? 1 : 0;
  game.forestFade = lerp(game.forestFade, wantForest, 1 - Math.pow(0.001, dt * 1.4));
  // birds bank toward the player when close (later cycles home harder)
  for (const ent of entities) {
    if (ent.kind !== "birds" || ent.taken) continue;
    const bdx0 = ent.lane - player.x;
    const home = ent.homing || 0;
    const rel = ent.z - game.z; // positive = ahead of the camera
    if (home > 0 && Math.abs(bdx0) < 0.9 && rel > -4 && rel < 60) {
      ent.lane = clamp(ent.lane - Math.sign(bdx0) * home * dt, -1.1, 1.1);
    }
  }

  if (game.state === STATE.PLAYING) {
    // ---- tree course: the closer to the racing line, the more points ----
    if (game.phase === 0 && !game.plummeting) {
      const lineErr = Math.abs(player.x - courseCenter(game.z));
      game.onLine = lineErr < 0.16;
      if (game.onLine && !game.plummeting) {
        const tight = 1 - lineErr / 0.16;               // 1 = dead centre
        game.styleAcc += (14 + tight * 22) * dt;        // up to 36 pts/sec
        game.boost = Math.min(1, game.boost + 0.1 * dt); // riding the line refuels
        if (game.styleAcc >= 1) {
          const pts = Math.floor(game.styleAcc);
          game.styleAcc -= pts;
          game.score += pts;
          updateHud();
        }
      }
    } else {
      game.onLine = false;
    }

    for (const ent of entities) {
      if (ent.taken) continue;
      const dz = ent.z - game.z;
      if (dz > 2.4 || dz < -2.4) continue;
      const dx = Math.abs(ent.lane - player.x);
      if (ent.kind === "ring") {
        const altOff = Math.abs((ent.alt ?? 0.35) - player.y);
        if (dx < 0.3 && altOff < 0.24) {
          ent.taken = true;
          game.combo += 1;
          game.score += 25 * game.combo;
          game.boost = Math.min(1, game.boost + 0.18); // rings refuel boost
          Sound.chime(game.combo);
          updateHud();
        } else if (dz < 0) {
          ent.taken = true; // missed — break the combo
          game.combo = 0;
          updateHud();
        }
      } else if (ent.kind === "seed") {
        if (dx < 0.17 && Math.abs(ent.alt - player.y) < 0.13) {
          ent.taken = true;
          game.score += 10;
          game.boost = Math.min(1, game.boost + 0.05);
          Sound.seed();
          updateHud();
        }
      } else if (ent.kind === "birds") {
        const bx = ent.lane
          + Math.sin(game.time * 1.3 + ent.phase) * 0.25
          + Math.sin(game.time * 0.4 + ent.phase) * (ent.drift || 0) * 8;
        const bdx = Math.abs(bx - player.x);
        if (bdx < 0.2 && Math.abs(0.45 - player.y) < 0.2) {
          // a strike shoves you off the course line
          damage(Math.sign(player.x - bx || 1) * 1.8);
        } else if (!ent.grazed && dz < 0.4 && bdx < 0.4) {
          ent.grazed = true; // threaded the flock
          game.score += 50;
          game.boost = Math.min(1, game.boost + 0.1);
          addToast("THREADED THE FLOCK +50");
          Sound.chime(3);
          updateHud();
        }
      }
    }
    // ---- course trees: solid slalom obstacles ----
    for (const t of courseTrees) {
      if (t.hit) continue;
      const dz = t.z - game.z;
      if (dz > 1.6 || dz < -1.6) continue;
      const dx = Math.abs(t.lane - player.x);
      const canopyLow = t.h * 0.16; // tree tops sit around mid-altitude
      if (dx < 0.16 && player.y < canopyLow + 0.28) {
        t.hit = true;
        damage(Math.sign(player.x - t.lane || 1) * 1.5); // bounced sideways
      } else if (!t.grazed && dz < 0.3 && dx < 0.32) {
        t.grazed = true; // shaved the canopy without hitting it
        game.score += 25;
        game.boost = Math.min(1, game.boost + 0.08);
        addToast("NEEDLE SHAVE +25");
        Sound.chime(2);
        updateHud();
      }
    }
    Sound.wind(speedNorm, game.boosting);
  } else {
    Sound.wind(0.25, false);
  }
}

/* ============================================================
   MAIN LOOP
   ============================================================ */
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);