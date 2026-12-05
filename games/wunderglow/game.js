/* =====================================================================
   WUNDERGLOW — a holiday light tunnel runner
   ---------------------------------------------------------------------
   You are a spark of light flying through an endless tunnel of neon
   holiday bulbs (the "50 acres of magic" walkway of the source image).
   Steer through the rings, collect snowflake orbs, dodge frost shards,
   and light up 50 acres before your glow burns out.

   Plain HTML/CSS/JS. No dependencies. Runs from file:// or any server.
   ===================================================================== */

(() => {
  "use strict";

  /* ---------------- DOM ---------------- */

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const hudScore = document.getElementById("hud-score");
  const hudBest = document.getElementById("hud-best");
  const hudCombo = document.getElementById("hud-combo");
  const hudAcresFill = document.getElementById("hud-acres-fill");
  const hudAcresLabel = document.getElementById("hud-acres-label");
  const hudLives = Array.from(document.querySelectorAll("#hud-lives span"));

  const screenAttract = document.getElementById("screen-attract");
  const screenPause = document.getElementById("screen-pause");
  const screenOver = document.getElementById("screen-over");
  const screenWin = document.getElementById("screen-win");
  const attractBest = document.getElementById("attract-best");
  const overStats = document.getElementById("over-stats");
  const winStats = document.getElementById("win-stats");

  const muteBtn = document.getElementById("mute-btn");

  /* ---------------- Tuning ---------------- */

  const CFG = {
    ringSpacing: 150,        // world units between light rings
    ringVisible: 34,         // how many rings are drawn
    tunnelRadius: 260,       // radius of the light tunnel
    baseSpeed: 430,          // forward speed, world units / second
    maxSpeed: 980,
    speedRamp: 5.2,          // speed gained per second of flight
    playerLerp: 7.5,         // how quickly the player follows the target
    winAcres: 50,
    lives: 3,
    invulnTime: 1.8,         // seconds of mercy after a hit
    orbScore: 100,
    orbPerRingChance: 0.42,
    shardPerRingChance: 0.3, // scales up with distance
    shardDoubleChance: 0.35,
    snowCount: 110,
    bestKey: "wunderglow-best",
  };

  const PALETTE = [
    [111, 227, 255], // cyan
    [143, 123, 255], // violet
    [255, 122, 217], // pink
    [125, 255, 196], // mint
    [255, 211, 107], // gold
    [255, 255, 255], // white
  ];

  /* ---------------- State ---------------- */

  const S = {
    mode: "attract", // attract | play | pause | over | win
    time: 0,
    last: 0,
    dpr: 1,
    w: 0,
    h: 0,
    winDone: false,
    // run state
    distance: 0,     // world units travelled
    speed: CFG.baseSpeed,
    score: 0,
    best: loadBest(),
    lives: CFG.lives,
    combo: 0,
    comboTimer: 0,
    invuln: 0,
    shake: 0,
    flash: 0,
    // player: normalized position inside the tunnel (-1..1 on each axis)
    px: 0,
    py: 0,
    tx: 0,
    ty: 0,
    // rings: array of {d, hue, bulbs[], spin}
    rings: [],
    // entities: orbs & shards
    orbs: [],
    shards: [],
    particles: [],
    snow: [],
    // input
    keys: new Set(),
    pointer: null,
    // attract autopilot
    autoT: 0,
    // misc
    hudCache: {},
    muted: false,
    ringIndex: 0,
  };

  /* ---------------- Helpers ---------------- */

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  function loadBest() {
    try { return parseInt(localStorage.getItem(CFG.bestKey) || "0", 10) || 0; }
    catch { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem(CFG.bestKey, String(v)); } catch { /* private mode */ }
  }

  function acres() { return S.distance / 1000; }

  /* ---------------- Audio (WebAudio, no assets) ---------------- */

  const AudioSys = {
    ctx: null,
    master: null,
    ensure() {
      if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = S.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    },
    setMuted(m) {
      S.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.5;
      muteBtn.textContent = m ? "SOUND OFF" : "SOUND ON";
    },
    blip(freq, dur, type, gain, when = 0) {
      if (!this.ctx || S.muted) return;
      const t = this.ctx.currentTime + when;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.05);
    },
    orb(combo) {
      const step = Math.min(combo, 12);
      const f = 520 * Math.pow(2, step / 12);
      this.blip(f, 0.16, "sine", 0.22);
      this.blip(f * 2, 0.1, "triangle", 0.08, 0.02);
    },
    hit() {
      this.blip(140, 0.3, "sawtooth", 0.3);
      this.blip(90, 0.45, "square", 0.18, 0.03);
    },
    start() {
      [392, 523, 659, 784].forEach((f, i) => this.blip(f, 0.18, "triangle", 0.18, i * 0.09));
    },
    win() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => this.blip(f, 0.3, "triangle", 0.2, i * 0.12));
    },
    over() {
      [330, 262, 196, 131].forEach((f, i) => this.blip(f, 0.35, "sawtooth", 0.14, i * 0.16));
    },
  };

  /* ---------------- Viewport ---------------- */

  function resize() {
    S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.w = window.innerWidth;
    S.h = window.innerHeight;
    canvas.width = Math.round(S.w * S.dpr);
    canvas.height = Math.round(S.h * S.dpr);
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    buildSnow();
  }

  function buildSnow() {
    S.snow = [];
    for (let i = 0; i < CFG.snowCount; i++) {
      S.snow.push({
        x: rand(0, S.w), y: rand(0, S.h),
        z: rand(0.25, 1),           // depth: parallax + size
        vx: rand(-14, 14), vy: rand(18, 60),
        ph: rand(0, Math.PI * 2),
      });
    }
  }

  /* ---------------- Tunnel rings ---------------- */

  function makeRing(dist) {
    const bulbs = [];
    const count = 32;
    const baseHue = (S.ringIndex * 2) % PALETTE.length;
    for (let i = 0; i < count; i++) {
      bulbs.push({
        a: (i / count) * Math.PI * 2,
        c: PALETTE[(baseHue + (i % 3)) % PALETTE.length],
        tw: rand(0, Math.PI * 2),
        twSpeed: rand(1.5, 4),
      });
    }
    return { d: dist, hue: baseHue, bulbs, spin: rand(-0.25, 0.25) };
  }

  function seedRings() {
    S.rings = [];
    S.ringIndex = 0;
    let d = 0;
    for (let i = 0; i < CFG.ringVisible + 4; i++) {
      S.rings.push(makeRing(d));
      d += CFG.ringSpacing;
      S.ringIndex++;
    }
  }

  /* ---------------- Entities ---------------- */

  function spawnForRing(ring) {
    // Only spawn gameplay entities in play mode; the attract tunnel is pure ambience.
    if (S.mode !== "play") return;
    const d = ring.d;
    const progress = clamp(S.distance / 60000, 0, 1); // 0..1 over ~60k units (~60 acres)

    // Snowflake orb
    if (Math.random() < CFG.orbPerRingChance) {
      S.orbs.push({
        d,
        a: rand(0, Math.PI * 2),
        r: rand(0.15, 0.8),
        taken: false,
        spin: rand(0, Math.PI * 2),
      });
    }

    // Frost shard (hazard) — chance grows with distance
    const shardChance = CFG.shardPerRingChance * (0.4 + progress);
    if (Math.random() < shardChance) {
      addShard(d, progress);
      if (Math.random() < CFG.shardDoubleChance * progress) addShard(d + CFG.ringSpacing * 0.5, progress);
    }
  }

  function addShard(d, progress) {
    S.shards.push({
      d,
      a: rand(0, Math.PI * 2),
      r: rand(0.25, 0.85),
      spin: rand(0, Math.PI * 2),
      size: rand(26, 40) * (1 + progress * 0.3),
    });
  }

  /* ---------------- Particles ---------------- */

  function burst(x, y, color, n, power) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(power * 0.3, power);
      S.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rand(0.4, 0.9),
        age: 0,
        color,
        size: rand(1.5, 4),
      });
    }
  }

  /* ---------------- Run control ---------------- */

  function startRun() {
    S.mode = "play";
    S.distance = 0;
    S.speed = CFG.baseSpeed;
    S.score = 0;
    S.lives = CFG.lives;
    S.combo = 0;
    S.comboTimer = 0;
    S.invuln = 1.2;
    S.shake = 0;
    S.flash = 0;
    S.winDone = false;
    S.px = S.py = S.tx = S.ty = 0;
    S.orbs = [];
    S.shards = [];
    S.particles = [];
    seedRings();
    // Pre-populate the seeded rings (skip the first stretch as a gentle intro).
    for (const ring of S.rings) {
      if (ring.d > 1500) spawnForRing(ring);
    }
    showScreen(null);
    hud.hidden = false;
    AudioSys.start();
  }

  function endRun(won) {
    S.mode = won ? "win" : "over";
    const finalScore = Math.floor(S.score);
    if (finalScore > S.best) { S.best = finalScore; saveBest(finalScore); }
    const stats =
      `SCORE ${finalScore.toLocaleString()}<br>` +
      `${acres().toFixed(1)} ACRES LIT &middot; BEST ${S.best.toLocaleString()}`;
    if (won) {
      winStats.innerHTML = stats;
      showScreen(screenWin);
      AudioSys.win();
    } else {
      overStats.innerHTML = stats;
      showScreen(screenOver);
      AudioSys.over();
    }
    hud.hidden = true;
  }

  function showScreen(el) {
    for (const s of [screenAttract, screenPause, screenOver, screenWin]) s.hidden = s !== el;
  }

  function hitPlayer() {
    if (S.invuln > 0) return;
    S.lives--;
    S.combo = 0;
    S.invuln = CFG.invulnTime;
    S.shake = 18;
    S.flash = 0.8;
    AudioSys.hit();
    const p = playerScreen();
    burst(p.x, p.y, [255, 120, 150], 26, 340);
    if (S.lives <= 0) endRun(false);
  }

  function playerScreen() {
    // Same projection as entities at the player plane (d = 240), so the
    // glow sits exactly where collisions happen.
    const f = focal();
    const scale = f / (240 + f);
    const R = CFG.tunnelRadius * scale * 2.2;
    return {
      x: S.w / 2 + S.px * R,
      y: S.h * 0.42 + S.py * R * 0.82,
    };
  }

  /* ---------------- Input ---------------- */

  function onKeyDown(e) {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    S.keys.add(k);

    if (k === "m") { AudioSys.ensure(); AudioSys.setMuted(!S.muted); return; }

    if (S.mode === "attract" && (k === " " || k === "enter")) {
      e.preventDefault();
      AudioSys.ensure();
      startRun();
      return;
    }
    if ((S.mode === "over" || S.mode === "win") && (k === " " || k === "enter" || k === "r")) {
      e.preventDefault();
      AudioSys.ensure();
      startRun();
      return;
    }
    if (S.mode === "win" && k === "e") {
      // endless mode: keep flying, no win screen again
      S.mode = "play";
      S.winDone = true;
      showScreen(null);
      hud.hidden = false;
      return;
    }
    if (k === "p" || k === "escape") {
      if (S.mode === "play") { S.mode = "pause"; showScreen(screenPause); }
      else if (S.mode === "pause") { S.mode = "play"; showScreen(null); }
    }
  }

  function onKeyUp(e) { S.keys.delete(e.key.toLowerCase()); }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function onPointerDown(e) {
    AudioSys.ensure();
    if (S.mode === "attract" || S.mode === "over" || S.mode === "win") { startRun(); return; }
    if (S.mode === "pause") { S.mode = "play"; showScreen(null); return; }
    S.pointer = pointerPos(e);
    if (canvas.setPointerCapture) {
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
  }

  function onPointerMove(e) {
    // Mouse steers by hovering; touch steers by dragging.
    if (e.pointerType === "mouse") { S.pointer = pointerPos(e); return; }
    if (!S.pointer) return;
    S.pointer = pointerPos(e);
  }

  function onPointerUp() { S.pointer = null; }

  function applyInput(dt) {
    // Keyboard steering
    let kx = 0, ky = 0;
    if (S.keys.has("arrowleft") || S.keys.has("a")) kx -= 1;
    if (S.keys.has("arrowright") || S.keys.has("d")) kx += 1;
    if (S.keys.has("arrowup") || S.keys.has("w")) ky -= 1;
    if (S.keys.has("arrowdown") || S.keys.has("s")) ky += 1;

    if (kx || ky) {
      const len = Math.hypot(kx, ky) || 1;
      S.tx = clamp(S.tx + (kx / len) * dt * 2.4, -1, 1);
      S.ty = clamp(S.ty + (ky / len) * dt * 2.4, -1, 1);
    } else if (S.pointer) {
      // Pointer maps to a target position inside the tunnel.
      const nx = (S.pointer.x / S.w) * 2 - 1;
      const ny = (S.pointer.y / S.h) * 2 - 1;
      S.tx = clamp(nx * 1.15, -1, 1);
      S.ty = clamp(ny * 1.15, -1, 1);
    }
    // If neither is used, the target stays where it was (the glow holds course).

    // Smooth follow
    const t = 1 - Math.exp(-CFG.playerLerp * dt);
    S.px = lerp(S.px, S.tx, t);
    S.py = lerp(S.py, S.ty, t);
  }

  function autopilot(dt) {
    // Attract-mode demo flight: a lazy figure-eight through the rings.
    S.autoT += dt;
    const t = S.autoT;
    S.tx = Math.sin(t * 0.7) * 0.55;
    S.ty = Math.sin(t * 1.1 + 1.3) * 0.4;
    const f = 1 - Math.exp(-3 * dt);
    S.px = lerp(S.px, S.tx, f);
    S.py = lerp(S.py, S.ty, f);
  }

  /* ---------------- Update ---------------- */

  function update(dt) {
    S.time += dt;

    // Snow always falls, even on menus.
    updateSnow(dt);
    updateParticles(dt);

    if (S.mode === "attract") {
      autopilot(dt);
      advanceWorld(dt, CFG.baseSpeed * 0.8);
      return;
    }
    if (S.mode !== "play") return;

    applyInput(dt);

    // Speed ramp
    S.speed = Math.min(CFG.maxSpeed, S.speed + CFG.speedRamp * dt);
    advanceWorld(dt, S.speed);

    // Score from distance
    S.score += dt * S.speed * 0.06;

    // Combo decay
    if (S.comboTimer > 0) {
      S.comboTimer -= dt;
      if (S.comboTimer <= 0) S.combo = 0;
    }

    if (S.invuln > 0) S.invuln -= dt;
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 40);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.2);

    // The player holds a fixed spot 240 units ahead of the camera;
    // entity distances (o.d / s.d) are camera-relative like the rings.
    const playerD = 240;

    // Collisions — orbs
    for (const o of S.orbs) {
      if (o.taken) continue;
      if (Math.abs(o.d - playerD) < 90) {
        const dx = Math.cos(o.a) * o.r - S.px;
        const dy = Math.sin(o.a) * o.r - S.py;
        if (dx * dx + dy * dy < 0.04) {
          o.taken = true;
          S.combo++;
          S.comboTimer = 2.5;
          const mult = 1 + Math.min(S.combo - 1, 10) * 0.25;
          S.score += CFG.orbScore * mult;
          AudioSys.orb(S.combo);
          const p = playerScreen();
          burst(p.x, p.y, [180, 240, 255], 14, 260);
        }
      }
    }

    // Collisions — shards
    if (S.invuln <= 0) {
      for (const s of S.shards) {
        if (Math.abs(s.d - playerD) < 70) {
          const dx = Math.cos(s.a) * s.r - S.px;
          const dy = Math.sin(s.a) * s.r - S.py;
          const rad = 0.1 + (s.size / 260) * 0.22;
          if (dx * dx + dy * dy < rad * rad) { hitPlayer(); break; }
        }
      }
    }

    // Win condition (guarded: a fatal hit above may have ended the run already).
    if (S.mode === "play" && !S.winDone && acres() >= CFG.winAcres) { endRun(true); return; }

    updateHud();
  }

  function advanceWorld(dt, speed) {
    const move = speed * dt;
    S.distance += move;

    // Recycle rings; fresh rings get entity spawns.
    for (const ring of S.rings) ring.d -= move;
    while (S.rings.length && S.rings[0].d < -CFG.ringSpacing) S.rings.shift();
    while (S.rings.length < CFG.ringVisible + 4) {
      const last = S.rings[S.rings.length - 1];
      const ring = makeRing(last.d + CFG.ringSpacing);
      S.ringIndex++;
      S.rings.push(ring);
      spawnForRing(ring);
    }

    // Entities travel with the world.
    for (const o of S.orbs) o.d -= move;
    for (const s of S.shards) s.d -= move;
    S.orbs = S.orbs.filter((o) => o.d > -200 && !o.taken);
    S.shards = S.shards.filter((s) => s.d > -200);
  }

  function updateSnow(dt) {
    const wind = Math.sin(S.time * 0.4) * 10;
    for (const f of S.snow) {
      f.x += (f.vx + wind) * f.z * dt;
      f.y += f.vy * f.z * dt;
      f.ph += dt * 2;
      if (f.y > S.h + 4) { f.y = -4; f.x = rand(0, S.w); }
      if (f.x < -4) f.x = S.w + 4;
      if (f.x > S.w + 4) f.x = -4;
    }
  }

  function updateParticles(dt) {
    for (const p of S.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.4 * dt;
      p.vy *= 1 - 2.4 * dt;
    }
    S.particles = S.particles.filter((p) => p.age < p.life);
  }

  /* ---------------- HUD ---------------- */

  function updateHud() {
    const score = Math.floor(S.score);
    if (S.hudCache.score !== score) {
      hudScore.textContent = score.toLocaleString();
      S.hudCache.score = score;
    }
    const best = Math.max(S.best, score);
    if (S.hudCache.best !== best) {
      hudBest.textContent = `BEST ${best.toLocaleString()}`;
      S.hudCache.best = best;
    }
    const a = acres();
    const pct = clamp((a / CFG.winAcres) * 100, 0, 100);
    hudAcresFill.style.width = pct.toFixed(1) + "%";
    const label = `${a.toFixed(1)} / ${CFG.winAcres} ACRES`;
    if (S.hudCache.label !== label) { hudAcresLabel.textContent = label; S.hudCache.label = label; }

    if (S.combo >= 2) {
      const txt = `COMBO ×${S.combo}`;
      if (S.hudCache.combo !== txt) {
        hudCombo.hidden = false;
        hudCombo.textContent = txt;
        hudCombo.classList.remove("pop");
        void hudCombo.offsetWidth; // restart the pop animation
        hudCombo.classList.add("pop");
        S.hudCache.combo = txt;
      }
    } else if (!hudCombo.hidden) {
      hudCombo.hidden = true;
      S.hudCache.combo = "";
    }

    for (let i = 0; i < hudLives.length; i++) {
      hudLives[i].classList.toggle("lost", i >= S.lives);
    }
  }

  /* ---------------- Render ---------------- */

  // Tunnel projection: rings live at world distance `d` ahead of the
  // camera. Perspective scale = focal / (d + focal); screen position is
  // the tunnel center plus a polar offset scaled by that factor.

  function focal() { return Math.min(S.w, S.h) * 0.9; }

  function project(d, ang, r) {
    const f = focal();
    const scale = f / (d + f);
    const cx = S.w / 2;
    const cy = S.h * 0.42;
    const R = CFG.tunnelRadius * scale * 2.2;
    return {
      x: cx + Math.cos(ang) * r * R,
      y: cy + Math.sin(ang) * r * R * 0.82, // slight ellipse for a walkway feel
      scale,
    };
  }

  function render() {
    const w = S.w, h = S.h;

    // Camera shake
    ctx.save();
    if (S.shake > 0.5) {
      ctx.translate(rand(-S.shake, S.shake) * 0.5, rand(-S.shake, S.shake) * 0.5);
    }

    drawBackground(w, h);
    drawTunnel(w, h);
    drawEntities();
    drawPlayer();
    drawParticles();
    drawSnow();

    ctx.restore();

    // Hit flash
    if (S.flash > 0) {
      ctx.fillStyle = `rgba(255,90,120,${S.flash * 0.35})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Vignette
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(2,0,10,0.55)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  function drawBackground(w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#0a0620");
    g.addColorStop(0.55, "#060312");
    g.addColorStop(1, "#03010a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Distant glow beyond the tunnel mouth
    const cx = w / 2, cy = h * 0.42;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.5);
    glow.addColorStop(0, "rgba(90,70,180,0.28)");
    glow.addColorStop(0.5, "rgba(40,30,90,0.12)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  // Pre-rendered radial glow sprite per palette color (white-hot core).
  const glowCache = new Map();
  function glowSprite(color) {
    let spr = glowCache.get(color);
    if (!spr) {
      spr = document.createElement("canvas");
      spr.width = spr.height = 64;
      const g = spr.getContext("2d");
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, "rgba(255,255,255,0.95)");
      grad.addColorStop(0.25, rgba(color, 0.9));
      grad.addColorStop(0.6, rgba(color, 0.28));
      grad.addColorStop(1, rgba(color, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      glowCache.set(color, spr);
    }
    return spr;
  }

  function drawTunnel(w, h) {
    // Draw far rings first so near rings overlap them.
    const rings = S.rings;
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      const d = ring.d;
      if (d < -60 || d > CFG.ringSpacing * CFG.ringVisible) continue;
      const f = focal();
      const scale = f / (d + f);
      const alpha = clamp(scale * 1.4, 0, 1);
      const R = CFG.tunnelRadius * scale * 2.2;
      const cx = w / 2, cy = h * 0.42;
      const spin = S.time * ring.spin + ring.hue;

      // Structure ring (faint arc)
      ctx.beginPath();
      ctx.ellipse(cx, cy, R, R * 0.82, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(120,110,200,${0.16 * alpha})`;
      ctx.lineWidth = Math.max(1, 3 * scale);
      ctx.stroke();

      // Bulbs — additive blending with pre-rendered glow sprites (fast).
      ctx.globalCompositeOperation = "lighter";
      for (const b of ring.bulbs) {
        const a = b.a + spin;
        const tw = 0.7 + 0.3 * Math.sin(S.time * b.twSpeed + b.tw);
        const x = cx + Math.cos(a) * R;
        const y = cy + Math.sin(a) * R * 0.82;
        const size = clamp(10 * scale * tw, 0.6, 24);
        const rad = size * 3;
        ctx.globalAlpha = clamp(alpha * (0.55 + 0.45 * tw), 0, 1);
        ctx.drawImage(glowSprite(b.c), x - rad, y - rad, rad * 2, rad * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }

    // Reflective walkway: a soft glowing floor band under the tunnel mouth.
    const floorY = h * 0.42 + CFG.tunnelRadius * 0.82 * (focal() / (focal() + 40)) * 2.2 * 0.55;
    const fg = ctx.createLinearGradient(0, floorY - 160, 0, h);
    fg.addColorStop(0, "rgba(90,140,255,0)");
    fg.addColorStop(0.45, "rgba(90,140,255,0.10)");
    fg.addColorStop(1, "rgba(60,90,200,0.02)");
    ctx.fillStyle = fg;
    ctx.fillRect(0, floorY - 160, w, h - floorY + 160);
  }

  function drawEntities() {
    // Orbs (snowflakes)
    for (const o of S.orbs) {
      const d = o.d; // already camera-relative
      if (d < -40 || d > 4200) continue;
      const p = project(d, o.a, o.r);
      const size = clamp(16 * p.scale * 2.2, 2, 40);
      o.spin += 0.02;

      // halo
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 2.6);
      g.addColorStop(0, "rgba(190,240,255,0.55)");
      g.addColorStop(1, "rgba(190,240,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 2.6, 0, Math.PI * 2);
      ctx.fill();

      drawSnowflake(p.x, p.y, size, o.spin, "rgba(230,250,255,0.95)");
    }

    // Shards (frost hazards)
    for (const s of S.shards) {
      const d = s.d; // already camera-relative
      if (d < -40 || d > 4200) continue;
      const p = project(d, s.a, s.r);
      const size = clamp((s.size / 30) * 22 * p.scale * 2.2, 3, 60);
      s.spin += 0.03;

      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 2);
      g.addColorStop(0, "rgba(255,110,140,0.4)");
      g.addColorStop(1, "rgba(255,110,140,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(s.spin);
      ctx.fillStyle = "rgba(255,140,165,0.9)";
      ctx.strokeStyle = "rgba(255,220,230,0.9)";
      ctx.lineWidth = Math.max(1, size * 0.08);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rr = i % 2 === 0 ? size : size * 0.45;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSnowflake(x, y, size, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, size * 0.14);
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ex = Math.cos(a) * size, ey = Math.sin(a) * size;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      // little branches
      const bx = Math.cos(a) * size * 0.6, by = Math.sin(a) * size * 0.6;
      const pa = a + 0.5, pb = a - 0.5;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(pa) * size * 0.3, by + Math.sin(pa) * size * 0.3);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(pb) * size * 0.3, by + Math.sin(pb) * size * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlayer() {
    if (S.mode === "over") return;
    const p = playerScreen();
    const blink = S.invuln > 0 && Math.floor(S.time * 12) % 2 === 0;
    if (blink) return;

    const pulse = 1 + 0.12 * Math.sin(S.time * 6);
    const size = 15 * pulse;

    // trail glow
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 4);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.25, "rgba(150,220,255,0.5)");
    g.addColorStop(1, "rgba(150,220,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size * 4, 0, Math.PI * 2);
    ctx.fill();

    // core
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(p.x, p.y, size * 0.6, 0, Math.PI * 2);
    ctx.fill();

    // sparkle cross
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - size * 1.8, p.y);
    ctx.lineTo(p.x + size * 1.8, p.y);
    ctx.moveTo(p.x, p.y - size * 1.8);
    ctx.lineTo(p.x, p.y + size * 1.8);
    ctx.stroke();

    // motion streaks behind the glow
    ctx.strokeStyle = "rgba(140,210,255,0.35)";
    ctx.lineWidth = 2;
    for (let i = 1; i <= 3; i++) {
      const off = i * 16 + ((S.time * 300) % 16);
      ctx.beginPath();
      ctx.moveTo(p.x - size * 1.2, p.y + off);
      ctx.lineTo(p.x + size * 1.2, p.y + off);
      ctx.stroke();
    }
  }

  function drawParticles() {
    for (const p of S.particles) {
      const a = 1 - p.age / p.life;
      ctx.fillStyle = rgba(p.color, a);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSnow() {
    ctx.fillStyle = "rgba(230,240,255,0.8)";
    for (const f of S.snow) {
      const s = f.z * 2.4;
      ctx.globalAlpha = 0.25 + f.z * 0.5;
      ctx.beginPath();
      ctx.arc(f.x + Math.sin(f.ph) * 3, f.y, s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- Main loop ---------------- */

  function frame(ts) {
    if (!S.last) S.last = ts;
    let dt = (ts - S.last) / 1000;
    S.last = ts;
    dt = Math.min(dt, 0.05); // clamp big pauses (tab switch)

    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  /* ---------------- Boot ---------------- */

  function boot() {
    resize();
    window.addEventListener("resize", resize);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    // Tapping a menu screen also starts/resumes.
    for (const s of [screenAttract, screenOver, screenWin, screenPause]) {
      s.addEventListener("click", () => {
        AudioSys.ensure();
        if (S.mode === "pause") { S.mode = "play"; showScreen(null); return; }
        if (S.mode !== "play") startRun();
      });
    }

    muteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      AudioSys.ensure();
      AudioSys.setMuted(!S.muted);
      muteBtn.blur(); // keep Space for the game, not the button
    });

    // Auto-pause when the tab hides.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && S.mode === "play") { S.mode = "pause"; showScreen(screenPause); }
    });

    attractBest.textContent = S.best > 0
      ? `BEST RUN — ${S.best.toLocaleString()} PTS`
      : "FIRST FLIGHT — MAKE IT SHINE";
    seedRings();
    showScreen(screenAttract);
    requestAnimationFrame(frame);
  }

  boot();
})();