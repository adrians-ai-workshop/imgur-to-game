(() => {
  "use strict";

  const canvas = document.querySelector("#game");
  const ctx = canvas.getContext("2d");
  const hud = document.querySelector("#hud");
  const attract = document.querySelector("#attract");
  const pauseOverlay = document.querySelector("#pause");
  const resultOverlay = document.querySelector("#result");
  const touchControls = document.querySelector("#touch");
  const scoreEl = document.querySelector("#hud-score");
  const timeEl = document.querySelector("#hud-time");
  const ammoEl = document.querySelector("#hud-ammo");
  const heartsEl = document.querySelector("#hud-hearts");
  const levelTagEl = document.querySelector("#level-tag");
  const levelNameEl = document.querySelector("#level-name");
  const comboEl = document.querySelector("#hud-combo");
  const bestEl = document.querySelector("#best-score");
  const resultKicker = document.querySelector("#result-kicker");
  const resultTitle = document.querySelector("#result-title");
  const resultBody = document.querySelector("#result-body");
  const resultButton = document.querySelector("#result-button");
  const muteButton = document.querySelector("#mute-button");

  const GRAVITY = 1400;
  const JUMP_SPEED = 780;
  const DOUBLE_JUMP_SPEED = 680;
  const MAX_FALL_SPEED = 1150;
  const GLIDE_FALL_SPEED = 110;
  const RUN_SPEED = 270;

  const COLORS = {
    ink: "#2b1a14",
    paper: "#f6e3c0",
    paperDeep: "#e8cfa2",
    red: "#d94b3d",
    redDeep: "#a8322b",
    coral: "#e96f5b",
    gold: "#f0b13f",
    goldLight: "#ffd978",
    teal: "#2f9e7d",
    tealDeep: "#1f745c",
    blue: "#8fc7d6",
    blueDeep: "#5d9fb4",
    shadow: "rgba(43, 26, 20, 0.28)"
  };

  const LEVELS = [
    {
      name: "FIRST FOLD",
      width: 2800,
      time: 90,
      ground: [[0, 900], [1010, 1700], [1810, 2800]],
      platforms: [
        { x: 420, y: 520, w: 180, h: 24 }, { x: 700, y: 430, w: 150, h: 24 },
        { x: 1080, y: 500, w: 180, h: 24 }, { x: 1350, y: 410, w: 160, h: 24 },
        { x: 1900, y: 500, w: 200, h: 24 }, { x: 2200, y: 420, w: 170, h: 24 },
        { x: 2450, y: 510, w: 150, h: 24 }
      ],
      motes: [
        [470, 470], [560, 470], [760, 380], [1130, 450], [1240, 450],
        [1400, 360], [1950, 450], [2060, 450], [2250, 370], [2500, 460]
      ],
      seals: [[780, 385], [1430, 365], [2280, 375]],
      enemies: [
        { type: "shade", x: 520, y: 580, min: 430, max: 820, speed: 55 },
        { type: "moth", x: 930, y: 390, min: 850, max: 1000, speed: 70, phase: 0.4 },
        { type: "shade", x: 1250, y: 580, min: 1080, max: 1640, speed: 62 },
        { type: "moth", x: 1760, y: 330, min: 1710, max: 1810, speed: 85, phase: 1.2 },
        { type: "shade", x: 2050, y: 580, min: 1850, max: 2380, speed: 68 }
      ],
      spikes: [], winds: [], checkpoint: 1120, goal: 2670
    },
    {
      name: "RIBBON HILLS",
      width: 3200,
      time: 95,
      ground: [[0, 700], [820, 1450], [1580, 2350], [2480, 3200]],
      platforms: [
        { x: 520, y: 500, w: 160, h: 24 }, { x: 760, y: 420, w: 140, h: 24 },
        { x: 700, y: 535, w: 120, h: 20, move: { range: 90, speed: 1.1, phase: 0 } },
        { x: 1000, y: 500, w: 170, h: 24 }, { x: 1250, y: 410, w: 150, h: 24 },
        { x: 1450, y: 535, w: 120, h: 20, move: { range: 100, speed: 1.25, phase: 1.4 } },
        { x: 1650, y: 500, w: 180, h: 24 }, { x: 1950, y: 410, w: 160, h: 24 },
        { x: 2200, y: 500, w: 170, h: 24 }, { x: 2550, y: 420, w: 160, h: 24 },
        { x: 2800, y: 500, w: 180, h: 24 }
      ],
      motes: [
        [560, 450], [810, 370], [1040, 450], [1150, 450], [1300, 360],
        [1690, 450], [1800, 450], [2000, 360], [2250, 450], [2600, 370], [2850, 450]
      ],
      seals: [[830, 375], [1320, 365], [2630, 375]],
      enemies: [
        { type: "shade", x: 300, y: 580, min: 80, max: 640, speed: 62 },
        { type: "moth", x: 900, y: 330, min: 820, max: 980, speed: 95, phase: 0.2 },
        { type: "shade", x: 1100, y: 580, min: 900, max: 1400, speed: 70 },
        { type: "moth", x: 1510, y: 300, min: 1450, max: 1580, speed: 100, phase: 1.1 },
        { type: "shade", x: 1750, y: 580, min: 1620, max: 2300, speed: 76 },
        { type: "moth", x: 2400, y: 320, min: 2350, max: 2480, speed: 105, phase: 2.2 },
        { type: "shade", x: 2700, y: 580, min: 2520, max: 3150, speed: 80 }
      ],
      spikes: [], winds: [], checkpoint: 1660, goal: 3070
    },
    {
      name: "THE LONG SHADOW",
      width: 3400,
      time: 100,
      ground: [[0, 850], [980, 1700], [1850, 2600], [2750, 3400]],
      platforms: [
        { x: 300, y: 500, w: 170, h: 24 }, { x: 560, y: 410, w: 150, h: 24 },
        { x: 900, y: 500, w: 170, h: 24 }, { x: 1200, y: 400, w: 160, h: 24 },
        { x: 1500, y: 500, w: 170, h: 24 }, { x: 1900, y: 480, w: 180, h: 24 },
        { x: 2200, y: 390, w: 160, h: 24 }, { x: 2500, y: 500, w: 170, h: 24 },
        { x: 2800, y: 420, w: 160, h: 24 }, { x: 3100, y: 500, w: 170, h: 24 }
      ],
      motes: [
        [340, 450], [430, 450], [610, 360], [950, 450], [1060, 450],
        [1250, 350], [1550, 450], [1950, 430], [2250, 340], [2550, 450], [2850, 370], [3150, 450]
      ],
      seals: [[630, 365], [1280, 355], [2280, 345]],
      enemies: [
        { type: "shade", x: 180, y: 580, min: 40, max: 780, speed: 72 },
        { type: "moth", x: 850, y: 300, min: 760, max: 950, speed: 110, phase: 0.5 },
        { type: "shade", x: 1100, y: 580, min: 1020, max: 1650, speed: 78 },
        { type: "moth", x: 1750, y: 280, min: 1700, max: 1850, speed: 115, phase: 1.7 },
        { type: "shade", x: 2000, y: 580, min: 1900, max: 2550, speed: 84 },
        { type: "moth", x: 2680, y: 300, min: 2600, max: 2750, speed: 120, phase: 2.5 },
        { type: "shade", x: 2900, y: 580, min: 2800, max: 3350, speed: 88 }
      ],
      spikes: [
        { x: 400, y: 598, w: 120, h: 22 }, { x: 1100, y: 598, w: 150, h: 22 },
        { x: 2000, y: 598, w: 150, h: 22 }, { x: 2900, y: 598, w: 150, h: 22 }
      ],
      winds: [], checkpoint: 1900, goal: 3270
    },
    {
      name: "WINDMILL FOLD",
      width: 3600,
      time: 105,
      ground: [[0, 800], [900, 1650], [1800, 2500], [2650, 3600]],
      platforms: [
        { x: 280, y: 500, w: 170, h: 24 }, { x: 560, y: 410, w: 150, h: 24 },
        { x: 800, y: 520, w: 120, h: 20, move: { range: 110, speed: 1.35, phase: 0.2 } },
        { x: 1000, y: 490, w: 170, h: 24 }, { x: 1300, y: 400, w: 160, h: 24 },
        { x: 1550, y: 520, w: 120, h: 20, move: { range: 120, speed: 1.45, phase: 1.1 } },
        { x: 1850, y: 490, w: 170, h: 24 }, { x: 2150, y: 400, w: 160, h: 24 },
        { x: 2400, y: 520, w: 120, h: 20, move: { range: 120, speed: 1.5, phase: 2.2 } },
        { x: 2700, y: 490, w: 170, h: 24 }, { x: 3000, y: 400, w: 160, h: 24 },
        { x: 3300, y: 490, w: 170, h: 24 }
      ],
      motes: [
        [330, 450], [430, 450], [610, 360], [1040, 440], [1150, 440],
        [1350, 350], [1890, 440], [2000, 440], [2200, 350], [2740, 440], [2850, 440], [3050, 350], [3350, 440]
      ],
      seals: [[630, 365], [1370, 355], [3070, 355]],
      enemies: [
        { type: "shade", x: 180, y: 580, min: 40, max: 730, speed: 78 },
        { type: "moth", x: 850, y: 290, min: 760, max: 900, speed: 120, phase: 0.1 },
        { type: "shade", x: 1100, y: 580, min: 950, max: 1600, speed: 84 },
        { type: "moth", x: 1700, y: 280, min: 1650, max: 1800, speed: 125, phase: 1.4 },
        { type: "shade", x: 1950, y: 580, min: 1850, max: 2450, speed: 90 },
        { type: "moth", x: 2580, y: 280, min: 2500, max: 2650, speed: 130, phase: 2.1 },
        { type: "shade", x: 2800, y: 580, min: 2700, max: 3550, speed: 94 }
      ],
      spikes: [], winds: [
        { x: 950, y: 250, w: 650, h: 350, force: -130 },
        { x: 1850, y: 250, w: 600, h: 350, force: 130 }
      ],
      checkpoint: 1850, goal: 3470
    },
    {
      name: "ECLIPSE",
      width: 3800,
      time: 120,
      ground: [[0, 1000], [1150, 2200], [2350, 3800]],
      platforms: [
        { x: 350, y: 500, w: 170, h: 24 }, { x: 650, y: 410, w: 150, h: 24 },
        { x: 1000, y: 500, w: 170, h: 24 }, { x: 1250, y: 420, w: 160, h: 24 },
        { x: 1550, y: 500, w: 170, h: 24 }, { x: 1850, y: 410, w: 160, h: 24 },
        { x: 2400, y: 500, w: 170, h: 24 }, { x: 2650, y: 420, w: 160, h: 24 },
        { x: 3300, y: 500, w: 170, h: 24 }
      ],
      motes: [
        [400, 450], [500, 450], [700, 360], [1040, 450], [1150, 450],
        [1300, 370], [1600, 450], [1900, 360], [2440, 450], [2550, 450],
        [2700, 370], [3350, 450], [3450, 450]
      ],
      seals: [[720, 365], [1635, 455], [2720, 375]],
      enemies: [
        { type: "shade", x: 180, y: 580, min: 40, max: 930, speed: 82 },
        { type: "moth", x: 1050, y: 290, min: 950, max: 1150, speed: 125, phase: 0.4 },
        { type: "shade", x: 1300, y: 580, min: 1200, max: 2150, speed: 88 },
        { type: "moth", x: 2250, y: 280, min: 2200, max: 2350, speed: 130, phase: 1.5 },
        { type: "shade", x: 2500, y: 580, min: 2400, max: 2750, speed: 92 }
      ],
      spikes: [], winds: [], checkpoint: 2400, goal: 3650,
      boss: { x: 3050, y: 420, hp: 10, maxHp: 10 }
    }
  ];

  const state = {
    mode: "attract",
    levelIndex: 0,
    level: null,
    score: 0,
    lives: 3,
    time: 0,
    elapsed: 0,
    last: 0,
    camera: { x: 0, y: 0, shake: 0 },
    combo: 0,
    comboTimer: 0,
    muted: false,
    best: Number(localStorage.getItem("paper-valley-best") || 0),
    toast: null,
    transition: 0
  };

  const view = { width: 0, height: 0, dpr: 1, scale: 1, vw: 960, vh: 540 };
  const keys = new Set();
  const pressed = new Set();
  const pointer = { x: 0, y: 0, active: false, fire: false };
  const particles = [];
  const projectiles = [];
  const enemyProjectiles = [];
  const player = {
    x: 80, y: 520, vx: 0, vy: 0, w: 26, h: 38, facing: 1,
    onGround: false, coyote: 0, jumpBuffer: 0, jumps: 0, gliding: false,
    dashTimer: 0, dashCooldown: 0, invulnerable: 0, ammo: 3, fireCooldown: 0,
    groundRef: null, anim: 0, scarf: []
  };

  let audioContext = null;
  let musicTimer = 0;
  let musicStep = 0;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function distance(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function resize() {
    view.width = window.innerWidth;
    view.height = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.scale = Math.min(view.height / 540, view.width / 480);
    view.vw = view.width / view.scale;
    view.vh = view.height / view.scale;
    canvas.width = Math.round(view.width * view.dpr);
    canvas.height = Math.round(view.height * view.dpr);
    canvas.style.width = `${view.width}px`;
    canvas.style.height = `${view.height}px`;
  }

  function ensureAudio() {
    if (!audioContext) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) audioContext = new AudioCtor();
    }
    if (audioContext && audioContext.state === "suspended") audioContext.resume();
  }

  function tone(frequency, duration, type = "sine", volume = 0.05, slide = 0) {
    if (state.muted || !audioContext) return;
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function noise(duration = 0.12, volume = 0.04) {
    if (state.muted || !audioContext) return;
    const length = Math.floor(audioContext.sampleRate * duration);
    const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = audioContext.createBufferSource();
    const gain = audioContext.createGain();
    const filter = audioContext.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(audioContext.destination);
    source.start();
  }

  function sfx(name) {
    if (name === "jump") tone(330, 0.16, "triangle", 0.045, 180);
    if (name === "dash") { noise(0.16, 0.035); tone(180, 0.14, "sawtooth", 0.025, 260); }
    if (name === "fire") { tone(720, 0.12, "square", 0.035, -420); noise(0.07, 0.018); }
    if (name === "mote") { tone(880, 0.1, "sine", 0.04, 260); tone(1320, 0.12, "sine", 0.025, 180); }
    if (name === "seal") { tone(520, 0.18, "triangle", 0.05, 180); setTimeout(() => tone(780, 0.22, "triangle", 0.045, 220), 90); }
    if (name === "hit") { noise(0.22, 0.06); tone(150, 0.24, "sawtooth", 0.04, -80); }
    if (name === "enemy") { tone(240, 0.12, "square", 0.03, -120); noise(0.1, 0.025); }
    if (name === "complete") [523, 659, 784, 1047].forEach((note, i) => setTimeout(() => tone(note, 0.28, "triangle", 0.045), i * 110));
    if (name === "boss") { tone(90, 0.5, "sawtooth", 0.05, -30); noise(0.4, 0.05); }
    if (name === "gameover") [392, 330, 262, 196].forEach((note, i) => setTimeout(() => tone(note, 0.35, "triangle", 0.04), i * 150));
  }

  function updateMusic(dt) {
    if (state.mode !== "playing" || state.muted || !audioContext) return;
    musicTimer -= dt;
    if (musicTimer > 0) return;
    musicTimer = 0.24;
    const melody = [392, 440, 523, 440, 349, 392, 440, 523, 587, 523, 440, 392, 330, 392, 440, 392];
    const note = melody[musicStep % melody.length];
    tone(note, 0.2, "triangle", 0.012);
    if (musicStep % 4 === 0) tone(note / 2, 0.28, "sine", 0.018);
    musicStep += 1;
  }

  function makeLevel(index) {
    const source = LEVELS[index];
    const level = {
      ...source,
      solids: [],
      motes: source.motes.map(([x, y], i) => ({ x, y, phase: i * 0.7, collected: false })),
      seals: source.seals.map(([x, y], i) => ({ x, y, phase: i * 1.3, collected: false })),
      enemies: source.enemies.map((enemy, i) => ({
        ...enemy, dir: i % 2 ? -1 : 1, hp: enemy.type === "shade" ? 2 : 1,
        w: enemy.type === "shade" ? 30 : 28, h: enemy.type === "shade" ? 34 : 26,
        alive: true, hitFlash: 0, phase: enemy.phase || i * 0.8
      })),
      boss: source.boss ? { ...source.boss, w: 110, h: 110, alive: true, hitFlash: 0, attackTimer: 1.6, summonTimer: 4.5, phase: 1 } : null
    };

    source.ground.forEach(([start, end]) => {
      level.solids.push({ x: start, y: 620, w: end - start, h: 280, kind: "ground", baseX: start });
    });
    source.platforms.forEach((platform) => {
      level.solids.push({
        ...platform, kind: "platform", baseX: platform.x,
        move: platform.move ? { ...platform.move, originX: platform.x } : null
      });
    });
    return level;
  }

  function startGame() {
    ensureAudio();
    state.score = 0;
    state.lives = 3;
    const requested = Number(new URLSearchParams(window.location.search).get("fold"));
    const startIndex = Number.isInteger(requested) && requested >= 1 && requested <= LEVELS.length ? requested - 1 : 0;
    state.levelIndex = startIndex;
    startLevel(startIndex);
  }

  function startLevel(index) {
    state.levelIndex = index;
    state.level = makeLevel(index);
    state.time = state.level.time;
    state.elapsed = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.transition = 0;
    state.mode = "playing";
    particles.length = 0;
    projectiles.length = 0;
    enemyProjectiles.length = 0;
    player.x = 80;
    player.y = 520;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.onGround = false;
    player.jumps = 0;
    player.dashTimer = 0;
    player.dashCooldown = 0;
    player.invulnerable = 1.2;
    player.ammo = 3;
    player.fireCooldown = 0;
    player.groundRef = null;
    player.scarf = [];
    state.camera.x = 0;
    state.camera.y = 0;
    attract.hidden = true;
    pauseOverlay.hidden = true;
    resultOverlay.hidden = true;
    hud.hidden = false;
    touchControls.hidden = !isTouchDevice();
    updateHud();
  }

  function isTouchDevice() {
    return window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window || window.innerWidth <= 720;
  }

  function updateHud() {
    scoreEl.textContent = String(state.score).padStart(6, "0");
    timeEl.textContent = String(Math.max(0, Math.ceil(state.time))).padStart(2, "0");
    ammoEl.textContent = String(player.ammo);
    levelTagEl.textContent = `FOLD ${state.levelIndex + 1} / ${LEVELS.length}`;
    levelNameEl.textContent = state.level.name;
    heartsEl.innerHTML = "";
    for (let i = 0; i < 3; i += 1) {
      const heart = document.createElement("span");
      heart.className = `heart${i < state.lives ? "" : " empty"}`;
      heartsEl.append(heart);
    }
    if (state.combo > 1 && state.comboTimer > 0) {
      comboEl.hidden = false;
      comboEl.textContent = `COMBO ×${state.combo}`;
    } else {
      comboEl.hidden = true;
    }
  }

  function showToast(text, duration = 2.2) {
    state.toast = { text, time: duration, max: duration };
  }

  function addScore(points, x, y, color = COLORS.gold) {
    state.score += points;
    spawnParticles(x, y, color, 8, 90);
  }

  function bumpCombo() {
    state.combo = Math.min(9, state.combo + 1);
    state.comboTimer = 3.2;
  }

  function spawnParticles(x, y, color, count = 8, speed = 100) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.35 + Math.random() * 0.65);
      particles.push({
        x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 30,
        life: 0.45 + Math.random() * 0.45, max: 0.9, size: 2 + Math.random() * 4,
        color, gravity: 260, rotation: Math.random() * Math.PI
      });
    }
  }

  function updateMovingPlatforms(dt) {
    state.level.solids.forEach((solid) => {
      if (!solid.move) return;
      const previous = solid.x;
      solid.x = solid.move.originX + Math.sin(state.elapsed * solid.move.speed + solid.move.phase) * solid.move.range;
      solid.dx = solid.x - previous;
    });
  }

  function updatePlayer(dt) {
    const left = keys.has("ArrowLeft") || keys.has("KeyA");
    const right = keys.has("ArrowRight") || keys.has("KeyD");
    const jumpHeld = keys.has("Space") || keys.has("ArrowUp") || keys.has("KeyW");
    const jumpPressed = pressed.has("Space") || pressed.has("ArrowUp") || pressed.has("KeyW");
    const dashPressed = pressed.has("ShiftLeft") || pressed.has("ShiftRight");
    const firePressed = pressed.has("KeyJ") || pressed.has("KeyZ") || pointer.fire || keys.has("KeyJ");

    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.fireCooldown = Math.max(0, player.fireCooldown - dt);
    player.invulnerable = Math.max(0, player.invulnerable - dt);
    player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
    if (jumpPressed) player.jumpBuffer = 0.14;

    if (player.groundRef && player.groundRef.move) player.x += player.groundRef.dx || 0;

    const direction = (right ? 1 : 0) - (left ? 1 : 0);
    if (direction) player.facing = direction;

    if (dashPressed && player.dashCooldown <= 0 && player.dashTimer <= 0) {
      player.dashTimer = 0.18;
      player.dashCooldown = 0.85;
      player.vy = Math.min(player.vy, -40);
      player.invulnerable = Math.max(player.invulnerable, 0.22);
      sfx("dash");
      spawnParticles(player.x, player.y + 18, COLORS.paper, 10, 130);
    }

    let windForce = 0;
    state.level.winds.forEach((wind) => {
      if (overlaps(player, wind)) windForce += wind.force;
    });

    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.vx = player.facing * 620;
      player.vy = 0;
    } else {
      const targetSpeed = direction * RUN_SPEED + windForce;
      const acceleration = player.onGround ? 1900 : 1250;
      player.vx = approach(player.vx, targetSpeed, acceleration * dt);
      player.vy += GRAVITY * dt;
      if (player.vy > MAX_FALL_SPEED) player.vy = MAX_FALL_SPEED;
    }

    if (player.jumpBuffer > 0 && (player.onGround || player.coyote > 0 || player.jumps < 2)) {
      if (player.onGround || player.coyote > 0) {
        player.vy = -JUMP_SPEED;
        player.jumps = 1;
        player.onGround = false;
        player.coyote = 0;
      } else if (player.jumps < 2) {
        player.vy = -DOUBLE_JUMP_SPEED;
        player.jumps = 2;
        spawnParticles(player.x, player.y + 18, COLORS.paper, 7, 80);
      }
      player.jumpBuffer = 0;
      sfx("jump");
    }

    player.gliding = false;
    if (jumpHeld && player.vy > 80 && player.jumps >= 1) {
      player.gliding = true;
      player.vy = Math.min(player.vy, GLIDE_FALL_SPEED);
    }

    const previousY = player.y;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    resolveVertical(previousY);
    resolveHorizontal();

    player.coyote = player.onGround ? 0.11 : Math.max(0, player.coyote - dt);
    if (player.onGround) player.jumps = 0;

    state.level.spikes.forEach((spike) => {
      if (overlaps(player, spike)) hurtPlayer("spike");
    });

    player.anim += Math.abs(player.vx) * dt * 0.045;
    player.scarf.unshift({ x: player.x, y: player.y + 12 });
    if (player.scarf.length > 9) player.scarf.pop();

    if (firePressed && player.ammo > 0 && player.fireCooldown <= 0) {
      player.ammo -= 1;
      player.fireCooldown = 0.28;
      const aim = getAimDirection();
      projectiles.push({
        x: player.x + player.w / 2 + aim.x * 18,
        y: player.y + player.h / 2 + aim.y * 18,
        vx: aim.x * 620, vy: aim.y * 620, r: 7, life: 1.5, trail: []
      });
      sfx("fire");
    }

    if (player.y > 900) hurtPlayer("fall");
  }

  function getAimDirection() {
    if (pointer.active) {
      const worldX = pointer.x / view.scale + state.camera.x;
      const worldY = pointer.y / view.scale + state.camera.y;
      const dx = worldX - (player.x + player.w / 2);
      const dy = worldY - (player.y + player.h / 2);
      const length = Math.hypot(dx, dy);
      if (length > 10) return { x: dx / length, y: dy / length };
    }
    return { x: player.facing, y: 0 };
  }

  function approach(value, target, amount) {
    if (value < target) return Math.min(value + amount, target);
    if (value > target) return Math.max(value - amount, target);
    return target;
  }

  function resolveHorizontal() {
    for (const solid of state.level.solids) {
      if (!overlaps(player, solid)) continue;
      if (player.vx > 0) player.x = solid.x - player.w;
      else if (player.vx < 0) player.x = solid.x + solid.w;
      player.vx = 0;
    }
  }

  function resolveVertical(previousY) {
    player.onGround = false;
    player.groundRef = null;
    for (const solid of state.level.solids) {
      if (player.x + player.w <= solid.x || player.x >= solid.x + solid.w) continue;
      if (player.vy >= 0 && previousY + player.h <= solid.y && player.y + player.h >= solid.y) {
        player.y = solid.y - player.h;
        player.vy = 0;
        player.onGround = true;
        player.groundRef = solid;
      } else if (player.vy < 0 && previousY >= solid.y + solid.h && player.y <= solid.y + solid.h) {
        player.y = solid.y + solid.h;
        player.vy = 40;
      }
    }
  }

  function updateCollectibles(dt) {
    state.level.motes.forEach((mote) => {
      if (mote.collected) return;
      mote.phase += dt * 2.4;
      if (distance(player.x + player.w / 2, player.y + player.h / 2, mote.x, mote.y) < 42) {
        mote.collected = true;
        player.ammo = Math.min(6, player.ammo + 1);
        addScore(100 * Math.max(1, state.combo), mote.x, mote.y, COLORS.goldLight);
        bumpCombo();
        state.comboTimer = 3.2;
        sfx("mote");
      }
    });

    state.level.seals.forEach((seal) => {
      if (seal.collected) return;
      seal.phase += dt * 1.8;
      if (distance(player.x + player.w / 2, player.y + player.h / 2, seal.x, seal.y) < 48) {
        seal.collected = true;
        addScore(500, seal.x, seal.y, COLORS.gold);
        bumpCombo();
        sfx("seal");
        showToast("SUN SEAL FOUND", 1.5);
      }
    });
  }

  function updateEnemies(dt) {
    state.level.enemies.forEach((enemy) => {
      if (!enemy.alive) return;
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      enemy.x += enemy.dir * enemy.speed * dt;
      if (enemy.x <= enemy.min) { enemy.x = enemy.min; enemy.dir = 1; }
      if (enemy.x >= enemy.max) { enemy.x = enemy.max; enemy.dir = -1; }
      if (enemy.type === "moth") {
        enemy.y = enemy.baseY ?? enemy.y;
        enemy.baseY = enemy.baseY ?? enemy.y;
        enemy.y = enemy.baseY + Math.sin(state.elapsed * 2.2 + enemy.phase) * 28;
      } else {
        const ground = state.level.solids.find((solid) => solid.kind === "ground" && enemy.x >= solid.x && enemy.x <= solid.x + solid.w);
        if (ground) enemy.y = ground.y - enemy.h;
      }
      if (player.invulnerable <= 0 && overlaps(player, enemy)) hurtPlayer("enemy");
    });

    projectiles.forEach((shot) => {
      state.level.enemies.forEach((enemy) => {
        if (!enemy.alive) return;
        if (distance(shot.x, shot.y, enemy.x + enemy.w / 2, enemy.y + enemy.h / 2) < enemy.h * 0.65 + shot.r) {
          shot.life = 0;
          enemy.hp -= 1;
          enemy.hitFlash = 0.12;
          spawnParticles(shot.x, shot.y, COLORS.goldLight, 5, 80);
          if (enemy.hp <= 0) {
            enemy.alive = false;
            addScore(250 * Math.max(1, state.combo), enemy.x, enemy.y, COLORS.coral);
            bumpCombo();
            sfx("enemy");
            state.level.motes.push({
              x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h / 2,
              phase: Math.random() * 6, collected: false
            });
          }
        }
      });
    });
  }

  function updateBoss(dt) {
    const boss = state.level.boss;
    if (!boss || !boss.alive) return;
    boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    boss.x = 3050 + Math.sin(state.elapsed * 0.72) * 125;
    boss.y = 420 + Math.sin(state.elapsed * 1.35) * 30;
    boss.attackTimer -= dt;
    boss.summonTimer -= dt;

    if (boss.attackTimer <= 0) {
      const count = boss.hp <= 5 ? 7 : 5;
      const baseAngle = Math.atan2(player.y + 18 - boss.y, player.x + 12 - boss.x);
      for (let i = 0; i < count; i += 1) {
        const angle = baseAngle + (i - (count - 1) / 2) * 0.22;
        enemyProjectiles.push({
          x: boss.x, y: boss.y, vx: Math.cos(angle) * 205, vy: Math.sin(angle) * 205,
          r: 8, life: 4.2, rotation: 0
        });
      }
      boss.attackTimer = boss.hp <= 5 ? 1.8 : 2.5;
      sfx("boss");
    }

    if (boss.summonTimer <= 0) {
      for (let i = 0; i < 2; i += 1) {
        state.level.enemies.push({
          type: "moth", x: boss.x - 70 + i * 140, y: boss.y + 80, baseY: boss.y + 80,
          min: boss.x - 180, max: boss.x + 180, speed: 125, dir: i ? 1 : -1,
          phase: i * 1.4, hp: 1, w: 28, h: 26, alive: true, hitFlash: 0
        });
      }
      boss.summonTimer = 5.2;
    }

    projectiles.forEach((shot) => {
      if (distance(shot.x, shot.y, boss.x, boss.y) < 78 + shot.r) {
        shot.life = 0;
        boss.hp -= 1;
        boss.hitFlash = 0.12;
        spawnParticles(shot.x, shot.y, COLORS.goldLight, 7, 110);
        if (boss.hp <= 0) {
          boss.alive = false;
          addScore(2500, boss.x, boss.y, COLORS.gold);
          spawnParticles(boss.x, boss.y, COLORS.red, 40, 220);
          sfx("complete");
          showToast("THE ECLIPSE IS FOLDED AWAY", 3);
        }
      }
    });

    if (player.invulnerable <= 0 && distance(player.x + 13, player.y + 19, boss.x, boss.y) < 66) hurtPlayer("boss");
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const shot = projectiles[i];
      shot.trail.unshift({ x: shot.x, y: shot.y });
      if (shot.trail.length > 7) shot.trail.pop();
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      if (shot.life <= 0 || shot.x < state.camera.x - 100 || shot.x > state.camera.x + view.vw + 100 || shot.y < state.camera.y - 100 || shot.y > state.camera.y + view.vh + 100) projectiles.splice(i, 1);
    }
    for (let i = enemyProjectiles.length - 1; i >= 0; i -= 1) {
      const shot = enemyProjectiles[i];
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.rotation += dt * 7;
      shot.life -= dt;
      if (shot.life <= 0 || shot.y > 700) {
        enemyProjectiles.splice(i, 1);
        continue;
      }
      if (player.invulnerable <= 0 && distance(shot.x, shot.y, player.x + 13, player.y + 19) < shot.r + 13) {
        shot.life = 0;
        hurtPlayer("shot");
      }
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += particle.gravity * dt;
      particle.rotation += dt * 5;
      if (particle.life <= 0) particles.splice(i, 1);
    }
  }

  function hurtPlayer(reason) {
    if (player.invulnerable > 0 || state.mode !== "playing") return false;
    state.lives -= 1;
    state.combo = 0;
    state.camera.shake = 12;
    sfx("hit");
    spawnParticles(player.x + 13, player.y + 19, COLORS.red, 18, 150);
    if (state.lives <= 0) {
      endGame();
      return true;
    }
    if (reason === "fall" || reason === "time") {
      respawn();
      showToast(reason === "time" ? "THE SUN SET — TRY AGAIN" : "A FOLD WAS LOST — TRY AGAIN", 2);
    } else {
      player.invulnerable = 1.6;
      player.vx = -player.facing * 220;
      player.vy = -260;
      showToast("PAPER TORE — KEEP GOING", 1.5);
    }
    updateHud();
    return true;
  }

  function respawn() {
    const checkpoint = state.level.checkpoint || 80;
    player.x = checkpoint;
    player.y = 520;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 1.8;
    player.dashTimer = 0;
    player.jumps = 0;
    player.groundRef = null;
    state.camera.x = clamp(checkpoint - view.vw * 0.35, 0, state.level.width - view.vw);
  }

  function updateGoal() {
    const sealsCollected = state.level.seals.filter((seal) => seal.collected).length;
    const bossDone = !state.level.boss || !state.level.boss.alive;
    const nearGoal = player.x + player.w > state.level.goal - 20;
    if (!nearGoal) return;
    if (sealsCollected < state.level.seals.length) {
      if (!state.toast || state.toast.text !== "THE GATE NEEDS EVERY SUN SEAL") {
        showToast("THE GATE NEEDS EVERY SUN SEAL", 1.8);
      }
      return;
    }
    if (!bossDone) {
      if (!state.toast || state.toast.text !== "THE ECLIPSE STILL GUARDS THE WAY") {
        showToast("THE ECLIPSE STILL GUARDS THE WAY", 1.8);
      }
      return;
    }
    completeLevel();
  }

  function completeLevel() {
    state.mode = "result";
    const timeBonus = Math.ceil(state.time) * 12;
    const lifeBonus = state.lives * 250;
    const sealBonus = state.level.seals.length * 500;
    state.score += timeBonus + lifeBonus + sealBonus;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem("paper-valley-best", String(state.best));
    }
    bestEl.textContent = String(state.best);
    sfx("complete");
    const final = state.levelIndex === LEVELS.length - 1;
    resultKicker.textContent = final ? "THE SUNLIGHT ARRIVED" : "FOLD COMPLETE";
    resultTitle.textContent = final ? "VALLEY DELIVERED" : "NICE FOLDING";
    resultBody.textContent = final
      ? `You carried the last light through all five folds. Final score ${state.score.toLocaleString()}.`
      : `Time bonus ${timeBonus} · Seal bonus ${sealBonus} · Score ${state.score.toLocaleString()}.`;
    resultButton.textContent = final ? "PLAY AGAIN" : "NEXT FOLD";
    resultOverlay.hidden = false;
    resultButton.focus();
    updateHud();
  }

  function advanceLevel() {
    if (state.levelIndex === LEVELS.length - 1 || state.lives <= 0) startGame();
    else startLevel(state.levelIndex + 1);
  }

  function endGame() {
    state.mode = "result";
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem("paper-valley-best", String(state.best));
    }
    bestEl.textContent = String(state.best);
    sfx("gameover");
    resultKicker.textContent = "THE PAPER SCATTERED";
    resultTitle.textContent = "TRY ANOTHER FOLD";
    resultBody.textContent = `You reached ${state.level.name.toLowerCase()} with ${state.score.toLocaleString()} points. The valley will wait for you.`;
    resultButton.textContent = "START AGAIN";
    resultOverlay.hidden = false;
    resultButton.focus();
    updateHud();
  }

  function updateCamera(dt) {
    const targetX = clamp(player.x - view.vw * 0.38, 0, Math.max(0, state.level.width - view.vw));
    const targetY = clamp(player.y - view.vh * 0.58, 0, Math.max(0, 900 - view.vh));
    state.camera.x = lerp(state.camera.x, targetX, 1 - Math.pow(0.001, dt));
    state.camera.y = lerp(state.camera.y, targetY, 1 - Math.pow(0.004, dt));
    state.camera.shake = Math.max(0, state.camera.shake - dt * 28);
  }

  function update(dt) {
    state.elapsed += dt;
    if (state.mode === "playing") {
      state.time -= dt;
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      if (state.comboTimer <= 0) state.combo = 0;
      if (state.time <= 0) {
        const penalized = hurtPlayer("time");
        state.time = penalized ? state.level.time : 0.5;
      }
      updateMovingPlatforms(dt);
      updatePlayer(dt);
      updateCollectibles(dt);
      updateEnemies(dt);
      updateBoss(dt);
      updateProjectiles(dt);
      updateGoal();
      updateCamera(dt);
      updateHud();
    }
    updateParticles(dt);
    if (state.toast) {
      state.toast.time -= dt;
      if (state.toast.time <= 0) state.toast = null;
    }
    updateMusic(dt);
  }

  /* ------------------------------------------------------------ drawing */

  const paperTexture = (() => {
    const texture = document.createElement("canvas");
    texture.width = 180;
    texture.height = 180;
    const tctx = texture.getContext("2d");
    const image = tctx.createImageData(texture.width, texture.height);
    for (let i = 0; i < image.data.length; i += 4) {
      const value = Math.random() > 0.5 ? 255 : 0;
      image.data[i] = value;
      image.data[i + 1] = value;
      image.data[i + 2] = value;
      image.data[i + 3] = Math.floor(Math.random() * 18);
    }
    tctx.putImageData(image, 0, 0);
    return ctx.createPattern(texture, "repeat");
  })();

  function roundedRect(x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPaperTexture(alpha = 0.35) {
    if (!paperTexture) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = paperTexture;
    ctx.fillRect(0, 0, view.vw, view.vh);
    ctx.restore();
  }

  function drawHill(baseY, amplitude, color, parallax, phase = 0) {
    const offset = -state.camera.x * parallax;
    ctx.beginPath();
    ctx.moveTo(-20, view.vh + 30);
    ctx.lineTo(-20, baseY);
    const step = 120;
    for (let x = -20; x <= view.vw + 140; x += step) {
      const worldX = x - offset;
      const wave = Math.sin(worldX * 0.006 + phase) * amplitude + Math.sin(worldX * 0.013 + phase * 1.7) * amplitude * 0.35;
      ctx.quadraticCurveTo(x + step * 0.5, baseY + wave, x + step, baseY + Math.sin((x + step - offset) * 0.006 + phase) * amplitude);
    }
    ctx.lineTo(view.vw + 140, view.vh + 30);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawHouse(x, y, scale = 1, wall = COLORS.blue, roof = COLORS.red) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(43, 26, 20, 0.18)";
    ctx.fillRect(7, 7, 58, 48);
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, 58, 48);
    ctx.beginPath();
    ctx.moveTo(-7, 2);
    ctx.lineTo(29, -28);
    ctx.lineTo(65, 2);
    ctx.closePath();
    ctx.fillStyle = roof;
    ctx.fill();
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(10, 18, 8, 15);
    ctx.fillRect(39, 18, 8, 15);
    ctx.restore();
  }

  function drawBackground(time, attractMode = false) {
    const sky = ctx.createLinearGradient(0, 0, 0, view.vh);
    sky.addColorStop(0, "#f7e8c8");
    sky.addColorStop(0.55, "#f3d49a");
    sky.addColorStop(1, "#e9a85d");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, view.vw, view.vh);

    const sunX = view.vw * 0.72 - (attractMode ? 0 : state.camera.x * 0.035);
    const sunY = view.vh * 0.24 - (attractMode ? 0 : state.camera.y * 0.02);
    ctx.save();
    ctx.shadowColor = "rgba(240, 177, 63, 0.55)";
    ctx.shadowBlur = 45;
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = COLORS.paper;
    for (let i = 0; i < 5; i += 1) {
      const x = ((i * 260 - state.camera.x * 0.08 + time * 5) % (view.vw + 300)) - 150;
      const y = 70 + (i % 2) * 42;
      ctx.beginPath();
      ctx.ellipse(x, y, 70, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawHill(view.vh * 0.58, 38, "#e9a45b", 0.08, 0.4);
    drawHill(view.vh * 0.66, 46, COLORS.coral, 0.14, 1.7);
    drawHill(view.vh * 0.74, 42, COLORS.teal, 0.2, 3.1);
    drawHill(view.vh * 0.83, 38, COLORS.gold, 0.27, 4.4);

    const houseOffset = -state.camera.x * 0.24;
    drawHouse(120 + houseOffset, view.vh * 0.66, 0.72, COLORS.blue, COLORS.red);
    drawHouse(520 + houseOffset, view.vh * 0.73, 0.58, "#a9cbd1", COLORS.redDeep);
    drawHouse(880 + houseOffset, view.vh * 0.79, 0.48, COLORS.blue, COLORS.red);

    drawPaperTexture(0.42);
  }

  function drawRedCanopy() {
    ctx.save();
    ctx.fillStyle = COLORS.red;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(view.vw, 0);
    ctx.lineTo(view.vw, 28);
    ctx.bezierCurveTo(view.vw * 0.82, 18, view.vw * 0.72, 70, view.vw * 0.58, 34);
    ctx.bezierCurveTo(view.vw * 0.42, 4, view.vw * 0.28, 62, 0, 30);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, view.vh);
    ctx.lineTo(34, view.vh);
    ctx.bezierCurveTo(18, view.vh * 0.78, 70, view.vh * 0.68, 30, view.vh * 0.52);
    ctx.bezierCurveTo(4, view.vh * 0.4, 62, view.vh * 0.28, 0, view.vh * 0.18);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(view.vw, 0);
    ctx.lineTo(view.vw, view.vh);
    ctx.lineTo(view.vw - 34, view.vh);
    ctx.bezierCurveTo(view.vw - 18, view.vh * 0.78, view.vw - 70, view.vh * 0.68, view.vw - 30, view.vh * 0.52);
    ctx.bezierCurveTo(view.vw - 4, view.vh * 0.4, view.vw - 62, view.vh * 0.28, view.vw, view.vh * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawGround(solid) {
    ctx.save();
    ctx.fillStyle = "rgba(43, 26, 20, 0.22)";
    ctx.fillRect(solid.x + 7, solid.y + 8, solid.w, solid.h);
    ctx.fillStyle = solid.kind === "ground" ? COLORS.tealDeep : COLORS.teal;
    ctx.fillRect(solid.x, solid.y, solid.w, solid.h);
    ctx.fillStyle = "#43b58f";
    ctx.fillRect(solid.x, solid.y, solid.w, 8);
    ctx.restore();
  }

  function drawPlatform(solid) {
    ctx.save();
    ctx.fillStyle = "rgba(43, 26, 20, 0.24)";
    roundedRect(solid.x + 6, solid.y + 7, solid.w, solid.h, 5);
    ctx.fill();
    ctx.fillStyle = COLORS.gold;
    roundedRect(solid.x, solid.y, solid.w, solid.h, 5);
    ctx.fill();
    ctx.fillStyle = COLORS.goldLight;
    ctx.fillRect(solid.x + 4, solid.y + 3, solid.w - 8, 4);
    ctx.restore();
  }

  function drawSpikes(spike) {
    ctx.save();
    ctx.fillStyle = COLORS.redDeep;
    const count = Math.max(1, Math.floor(spike.w / 24));
    const width = spike.w / count;
    for (let i = 0; i < count; i += 1) {
      ctx.beginPath();
      ctx.moveTo(spike.x + i * width, spike.y + spike.h);
      ctx.lineTo(spike.x + i * width + width / 2, spike.y);
      ctx.lineTo(spike.x + (i + 1) * width, spike.y + spike.h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWind(wind) {
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = COLORS.paper;
    ctx.lineWidth = 2;
    const direction = Math.sign(wind.force);
    for (let i = 0; i < 7; i += 1) {
      const y = wind.y + 25 + i * 42;
      const offset = ((state.elapsed * 90 * direction + i * 70) % 180 + 180) % 180;
      ctx.beginPath();
      ctx.moveTo(wind.x + offset, y);
      ctx.lineTo(wind.x + offset + 70 * direction, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMote(mote) {
    if (mote.collected) return;
    const bob = Math.sin(mote.phase) * 5;
    ctx.save();
    ctx.translate(mote.x, mote.y + bob);
    ctx.shadowColor = "rgba(240, 177, 63, 0.8)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = COLORS.goldLight;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 13 + Math.sin(mote.phase * 1.7) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawSeal(seal) {
    if (seal.collected) return;
    const bob = Math.sin(seal.phase) * 6;
    ctx.save();
    ctx.translate(seal.x, seal.y + bob);
    ctx.rotate(state.elapsed * 0.45);
    ctx.shadowColor = "rgba(240, 177, 63, 0.9)";
    ctx.shadowBlur = 26;
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const radius = i % 2 ? 15 : 24;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.paper;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEnemy(enemy) {
    if (!enemy.alive) return;
    ctx.save();
    ctx.translate(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2);
    if (enemy.hitFlash > 0) ctx.globalAlpha = 0.45;
    if (enemy.type === "moth") {
      const flap = Math.sin(state.elapsed * 12 + enemy.phase) * 0.55;
      ctx.rotate(Math.sin(state.elapsed * 2 + enemy.phase) * 0.12);
      ctx.fillStyle = COLORS.redDeep;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-24, -12 + flap * 12);
      ctx.lineTo(-18, 12);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(24, -12 + flap * 12);
      ctx.lineTo(18, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.gold;
      ctx.fillRect(-3, -5, 2, 2);
      ctx.fillRect(2, -5, 2, 2);
    } else {
      ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.moveTo(-15, 17);
      ctx.lineTo(-10, -14);
      ctx.lineTo(0, -20);
      ctx.lineTo(10, -14);
      ctx.lineTo(15, 17);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLORS.red;
      ctx.fillRect(-10, -4, 7, 4);
      ctx.fillRect(3, -4, 7, 4);
      ctx.fillStyle = COLORS.gold;
      ctx.fillRect(-8, 7, 16, 3);
    }
    ctx.restore();
  }

  function drawBoss(boss) {
    if (!boss || !boss.alive) return;
    ctx.save();
    ctx.translate(boss.x, boss.y);
    if (boss.hitFlash > 0) ctx.globalAlpha = 0.55;
    ctx.rotate(state.elapsed * 0.18);
    ctx.shadowColor = "rgba(43, 26, 20, 0.55)";
    ctx.shadowBlur = 30;
    ctx.fillStyle = COLORS.ink;
    ctx.beginPath();
    for (let i = 0; i < 24; i += 1) {
      const angle = (i / 24) * Math.PI * 2;
      const radius = i % 2 ? 48 : 72;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = COLORS.red;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = COLORS.red;
    ctx.beginPath();
    ctx.arc(-20, -5, 8, 0, Math.PI * 2);
    ctx.arc(20, -5, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(boss.x, boss.y - 92);
    ctx.fillStyle = "rgba(43, 26, 20, 0.72)";
    roundedRect(-62, -8, 124, 12, 6);
    ctx.fill();
    ctx.fillStyle = COLORS.red;
    roundedRect(-60, -6, 120 * (boss.hp / boss.maxHp), 8, 4);
    ctx.fill();
    ctx.restore();
  }

  function drawGoal() {
    const goal = state.level.goal;
    const unlocked = state.level.seals.every((seal) => seal.collected) && (!state.level.boss || !state.level.boss.alive);
    ctx.save();
    ctx.translate(goal, 620);
    if (unlocked) {
      ctx.shadowColor = "rgba(240, 177, 63, 0.8)";
      ctx.shadowBlur = 28;
    }
    ctx.fillStyle = "rgba(43, 26, 20, 0.2)";
    ctx.fillRect(8, 8, 76, 70);
    ctx.fillStyle = unlocked ? COLORS.blue : "#9aa9a5";
    ctx.fillRect(0, 0, 76, 70);
    ctx.beginPath();
    ctx.moveTo(-8, 2);
    ctx.lineTo(38, -38);
    ctx.lineTo(84, 2);
    ctx.closePath();
    ctx.fillStyle = COLORS.red;
    ctx.fill();
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(12, 24, 12, 22);
    ctx.fillRect(52, 24, 12, 22);
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(31, 38, 16, 32);
    ctx.shadowBlur = 0;
    if (!unlocked) {
      ctx.fillStyle = COLORS.paper;
      ctx.font = "bold 24px Georgia";
      ctx.textAlign = "center";
      ctx.fillText("✦", 38, 30);
    }
    ctx.restore();
  }

  function drawPlayer() {
    if (player.invulnerable > 0 && Math.floor(state.elapsed * 14) % 2 === 0) return;
    ctx.save();
    ctx.translate(player.x + player.w / 2, player.y + player.h / 2);

    if (player.gliding) {
      ctx.fillStyle = COLORS.paper;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-30, -12);
      ctx.lineTo(-22, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(30, -12);
      ctx.lineTo(22, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.fillStyle = COLORS.paper;
    ctx.beginPath();
    ctx.moveTo(-9, 17);
    ctx.lineTo(-7, -8);
    ctx.lineTo(0, -14);
    ctx.lineTo(8, -8);
    ctx.lineTo(10, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = COLORS.paper;
    ctx.beginPath();
    ctx.arc(player.facing * 2, -17, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(player.facing * 2 + (player.facing > 0 ? 2 : -6), -19, 3, 3);

    ctx.fillStyle = COLORS.red;
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.lineTo(-22 - Math.sin(state.elapsed * 9) * 4, -2);
    ctx.lineTo(-8, 1);
    ctx.closePath();
    ctx.fill();

    const stride = player.onGround ? Math.sin(player.anim) * 4 : 2;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-4, 16);
    ctx.lineTo(-5 + stride, 23);
    ctx.moveTo(5, 16);
    ctx.lineTo(5 - stride, 23);
    ctx.stroke();

    if (player.dashTimer > 0) {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = COLORS.goldLight;
      ctx.fillRect(-player.facing * 28, -12, 24, 28);
    }
    ctx.restore();
  }

  function drawProjectiles() {
    projectiles.forEach((shot) => {
      ctx.save();
      shot.trail.forEach((point, index) => {
        ctx.globalAlpha = (1 - index / shot.trail.length) * 0.45;
        ctx.fillStyle = COLORS.gold;
        ctx.beginPath();
        ctx.arc(point.x, point.y, shot.r * (1 - index / (shot.trail.length + 2)), 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.translate(shot.x, shot.y);
      ctx.shadowColor = COLORS.gold;
      ctx.shadowBlur = 16;
      ctx.fillStyle = COLORS.goldLight;
      ctx.beginPath();
      ctx.arc(0, 0, shot.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    enemyProjectiles.forEach((shot) => {
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(shot.rotation);
      ctx.fillStyle = COLORS.redDeep;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  function drawParticles() {
    particles.forEach((particle) => {
      ctx.save();
      ctx.globalAlpha = clamp(particle.life / particle.max, 0, 1);
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.rotation);
      ctx.fillStyle = particle.color;
      ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size);
      ctx.restore();
    });
  }

  function drawSealCompass() {
    if (state.mode !== "playing") return;
    const pending = state.level.seals.filter((seal) => !seal.collected);
    if (!pending.length) return;
    const playerCenterX = player.x + player.w / 2;
    const playerCenterY = player.y + player.h / 2;
    let target = pending[0];
    let bestDistance = Infinity;
    pending.forEach((seal) => {
      const d = distance(playerCenterX, playerCenterY, seal.x, seal.y);
      if (d < bestDistance) {
        bestDistance = d;
        target = seal;
      }
    });
    const screenX = target.x - state.camera.x;
    const screenY = target.y - state.camera.y;
    const margin = 42;
    if (screenX > margin && screenX < view.vw - margin && screenY > margin && screenY < view.vh - margin) return;

    const angle = Math.atan2(screenY - view.vh / 2, screenX - view.vw / 2);
    const radiusX = Math.max(40, view.vw / 2 - margin);
    const radiusY = Math.max(40, view.vh / 2 - margin);
    const scale = Math.min(radiusX / Math.abs(Math.cos(angle) || 0.0001), radiusY / Math.abs(Math.sin(angle) || 0.0001));
    const x = view.vw / 2 + Math.cos(angle) * scale;
    const y = view.vh / 2 + Math.sin(angle) * scale;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = COLORS.gold;
    ctx.shadowColor = "rgba(240, 177, 63, 0.9)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = COLORS.goldLight;
    ctx.font = "bold 11px Georgia";
    ctx.textAlign = "center";
    ctx.fillText("SUN SEAL", x, y + 26);
    ctx.restore();
  }

  function drawReticle() {
    if (!pointer.active || state.mode !== "playing") return;
    const x = pointer.x / view.scale;
    const y = pointer.y / view.scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "rgba(240, 177, 63, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.moveTo(-14, 0);
    ctx.lineTo(-5, 0);
    ctx.moveTo(14, 0);
    ctx.lineTo(5, 0);
    ctx.moveTo(0, -14);
    ctx.lineTo(0, -5);
    ctx.moveTo(0, 14);
    ctx.lineTo(0, 5);
    ctx.stroke();
    ctx.fillStyle = COLORS.goldLight;
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawToast() {
    if (!state.toast) return;
    const alpha = clamp(state.toast.time / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.font = "bold 18px Georgia";
    const width = ctx.measureText(state.toast.text).width + 36;
    ctx.fillStyle = "rgba(43, 26, 20, 0.82)";
    roundedRect(view.vw / 2 - width / 2, view.vh * 0.2, width, 38, 4);
    ctx.fill();
    ctx.fillStyle = COLORS.paper;
    ctx.fillText(state.toast.text, view.vw / 2, view.vh * 0.2 + 25);
    ctx.restore();
  }

  function drawGame() {
    ctx.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, 0, 0);
    ctx.clearRect(0, 0, view.vw, view.vh);
    drawBackground(state.elapsed);

    const shakeX = state.camera.shake ? (Math.random() - 0.5) * state.camera.shake : 0;
    const shakeY = state.camera.shake ? (Math.random() - 0.5) * state.camera.shake : 0;
    ctx.save();
    ctx.translate(-state.camera.x + shakeX, -state.camera.y + shakeY);

    state.level.winds.forEach(drawWind);
    state.level.solids.forEach((solid) => solid.kind === "ground" ? drawGround(solid) : drawPlatform(solid));
    state.level.spikes.forEach(drawSpikes);
    drawGoal();
    state.level.motes.forEach(drawMote);
    state.level.seals.forEach(drawSeal);
    state.level.enemies.forEach(drawEnemy);
    drawBoss(state.level.boss);
    drawProjectiles();
    drawPlayer();
    drawParticles();
    ctx.restore();

    drawRedCanopy();
    drawPaperTexture(0.18);
    drawSealCompass();
    drawReticle();
    drawToast();

    const vignette = ctx.createRadialGradient(view.vw / 2, view.vh / 2, view.vh * 0.25, view.vw / 2, view.vh / 2, Math.max(view.vw, view.vh) * 0.72);
    vignette.addColorStop(0, "rgba(43, 26, 20, 0)");
    vignette.addColorStop(1, "rgba(43, 26, 20, 0.28)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, view.vw, view.vh);
  }

  function drawAttract() {
    ctx.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, 0, 0);
    ctx.clearRect(0, 0, view.vw, view.vh);
    drawBackground(state.elapsed, true);
    drawRedCanopy();

    const t = state.elapsed;
    const x = view.vw * 0.5 + Math.sin(t * 0.7) * 90;
    const y = view.vh * 0.72 + Math.sin(t * 1.4) * 8;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.4, 1.4);
    ctx.fillStyle = COLORS.paper;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, 17);
    ctx.lineTo(-7, -8);
    ctx.lineTo(0, -14);
    ctx.lineTo(8, -8);
    ctx.lineTo(10, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2, -17, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.red;
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.lineTo(-24, -2);
    ctx.lineTo(-8, 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < 9; i += 1) {
      const moteX = ((i * 137 + t * 24) % (view.vw + 80)) - 40;
      const moteY = view.vh * 0.3 + Math.sin(t * 1.5 + i) * 70 + (i % 3) * 55;
      ctx.fillStyle = COLORS.goldLight;
      ctx.shadowColor = COLORS.gold;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(moteX, moteY, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    drawPaperTexture(0.2);
  }

  function frame(timestamp) {
    const dt = Math.min(0.033, (timestamp - state.last) / 1000 || 0);
    state.last = timestamp;
    update(dt);
    if (state.mode === "attract") drawAttract();
    else drawGame();
    pressed.clear();
    pointer.fire = false;
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------- input */

  const gameKeys = new Set([
    "ArrowLeft", "ArrowRight", "ArrowUp", "KeyA", "KeyD", "KeyW",
    "Space", "ShiftLeft", "ShiftRight", "KeyJ", "KeyZ", "KeyP", "KeyM", "Escape", "Enter"
  ]);

  window.addEventListener("keydown", (event) => {
    if (gameKeys.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);

    if (event.code === "Enter" && state.mode === "attract") startGame();
    if (event.code === "KeyP" || event.code === "Escape") {
      if (state.mode === "playing") togglePause();
      else if (state.mode === "paused") togglePause();
    }
    if (event.code === "KeyM") toggleMute();
  });

  window.addEventListener("keyup", (event) => keys.delete(event.code));

  canvas.addEventListener("pointermove", (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
  });

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
    pointer.fire = true;
    ensureAudio();
  });

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  window.addEventListener("blur", () => {
    keys.clear();
    if (state.mode === "playing") togglePause();
  });

  document.querySelector("#start-button").addEventListener("click", startGame);
  document.querySelector("#resume-button").addEventListener("click", togglePause);
  document.querySelector("#restart-button").addEventListener("click", () => startLevel(state.levelIndex));
  document.querySelector("#pause-button").addEventListener("click", togglePause);
  muteButton.addEventListener("click", toggleMute);
  resultButton.addEventListener("click", advanceLevel);

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
      pauseOverlay.hidden = false;
      document.querySelector("#resume-button").focus();
    } else if (state.mode === "paused") {
      state.mode = "playing";
      pauseOverlay.hidden = true;
    }
  }

  function toggleMute() {
    state.muted = !state.muted;
    muteButton.classList.toggle("off", state.muted);
    muteButton.textContent = state.muted ? "MUTED" : "SOUND";
    if (!state.muted) ensureAudio();
  }

  document.querySelectorAll(".touch-btn").forEach((button) => {
    const code = button.dataset.key;
    const release = (event) => {
      event.preventDefault();
      keys.delete(code);
    };
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      ensureAudio();
      keys.add(code);
      pressed.add(code);
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  });

  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 100));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state.mode === "playing") togglePause();
  });

  bestEl.textContent = String(state.best);
  resize();
  requestAnimationFrame(frame);

  if (new URLSearchParams(window.location.search).has("debug")) {
    window.__paperValley = {
      state,
      player,
      startLevel,
      startGame,
      teleport(x, y) {
        player.x = x;
        player.y = y;
        player.vx = 0;
        player.vy = 0;
      },
      collectAll() {
        state.level.motes.forEach((mote) => { mote.collected = true; });
        state.level.seals.forEach((seal) => { seal.collected = true; });
      },
      damageBoss(amount) {
        if (!state.level.boss) return;
        state.level.boss.hp = Math.max(0, state.level.boss.hp - amount);
        if (state.level.boss.hp <= 0) state.level.boss.alive = false;
      }
    };
  }
})();
