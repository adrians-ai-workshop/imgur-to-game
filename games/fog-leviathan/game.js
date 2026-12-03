(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const supportsFilter = typeof ctx.filter === "string";
  const reducedMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : false;
  const BEST_KEY = "fog-leviathan-best";
  const PLATES = 8;
  const CLIMB = 2.2;
  const RELOAD = 1.1;
  const PEOPLE = [[0.3, 0.88], [0.42, 0.9], [0.55, 0.86], [0.62, 0.92], [0.35, 0.94]];

  const $ = (id) => document.getElementById(id);
  const hud = $("hud"), waveEl = $("wave"), scoreEl = $("score"), comboEl = $("combo"), fogBar = $("fog-bar"),
    integrityBar = $("integrity-bar"), integrityText = $("integrity-text"), ammoEl = $("ammo"), flaresEl = $("flares"),
    flareBtn = $("flare-btn"), messageEl = $("message"), msgMain = $("msg-main"), msgSub = $("msg-sub"),
    overlay = $("overlay"), attractPanel = $("attract-panel"), pausePanel = $("pause-panel"), overPanel = $("over-panel"),
    overStats = $("over-stats"), bestLine = $("best-line"), startBtn = $("start-btn"), resumeBtn = $("resume-btn"),
    retryBtn = $("retry-btn");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const lerpP = (a, b, u) => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) });
  const persp = (u) => 1 - Math.pow(1 - u, 2.4);
  const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const horizonY = () => H * 0.46;
  const pivot = () => ({ x: W * 0.62, y: H * 1.06 });

  let W = 0, H = 0, DPR = 1;
  const fogCanvas = document.createElement("canvas");
  const fogCtx = fogCanvas.getContext("2d");
  const noiseCanvas = document.createElement("canvas");

  // ---------------------------------------------------------------- sound
  const Sound = {
    ctx: null, master: null, noise: null, muted: false,
    init() {
      if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.ambient();
    },
    setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.55; },
    ambient() {
      const src = this.ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
      const g = this.ctx.createGain(); g.gain.value = 0.045;
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.11;
      const lg = this.ctx.createGain(); lg.gain.value = 0.02;
      lfo.connect(lg); lg.connect(g.gain); lfo.start();
      src.connect(f); f.connect(g); g.connect(this.master); src.start();
    },
    tone(freq, type, dur, vol, slideTo, lp) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let out = o;
      if (lp) { const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; o.connect(f); out = f; }
      out.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    },
    burst(dur, vol, type, freq, slideTo) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, s = this.ctx.createBufferSource(); s.buffer = this.noise;
      const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
      if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
    },
    shot() { this.burst(0.14, 0.5, "bandpass", 1800, 300); this.tone(160, "square", 0.09, 0.18, 50); },
    flare() { this.burst(1.1, 0.22, "highpass", 2500, 900); },
    ignite() { this.burst(0.5, 0.3, "bandpass", 900, 200); },
    ping() { this.tone(1500, "sine", 0.22, 0.28, 700); this.tone(2300, "sine", 0.12, 0.12, 1800); },
    thud() { this.tone(65, "sine", 0.6, 0.9, 30); this.burst(0.5, 0.5, "lowpass", 350, 80); },
    roar() { this.tone(52, "sawtooth", 1.8, 0.45, 36, 900); this.tone(78, "sawtooth", 1.5, 0.25, 48, 600); this.burst(1.6, 0.35, "lowpass", 800, 150); },
    growl() { this.tone(48, "sawtooth", 1.2, 0.3, 40, 500); },
    rise() { this.tone(38, "sawtooth", 1.3, 0.25, 95, 600); this.burst(1.2, 0.2, "lowpass", 500, 200); },
    horn() { this.tone(110, "sine", 1.6, 0.22, 110); this.tone(165, "sine", 1.6, 0.12, 165); },
    splash() { this.burst(1.4, 0.5, "lowpass", 1800, 200); },
    hit() { this.tone(320, "triangle", 0.12, 0.25, 140); },
    stagger() { this.tone(220, "sawtooth", 0.9, 0.3, 55, 1400); this.burst(0.6, 0.3, "bandpass", 1200, 300); },
    squish() { this.burst(0.18, 0.35, "lowpass", 1200, 200); this.tone(240, "triangle", 0.1, 0.2, 90); },
    reload() { this.burst(0.3, 0.2, "highpass", 2000, 800); },
  };

  // ---------------------------------------------------------------- state
  const G = {
    state: "attract", demo: true, time: 0, wave: 1, score: 0, combo: 1, comboTimer: 0,
    best: Number(localStorage.getItem(BEST_KEY) || 0) || 0,
    integrity: 100, ammo: 6, maxAmmo: 6, reload: 0, fireCd: 0, flares: 4, maxFlares: 4,
    fogBase: 0.42, fog: 0.42, shake: 0, msg: null, waveTimer: 0, damageFlash: 0,
    lev: null, hatchlings: [], holes: [], tracers: [], flareShots: [], particles: [], floats: [],
    aim: { x: 0, y: 0, active: false }, keys: new Set(), muzzle: 0, hitMark: 0, hitMarkPos: null,
  };

  // ---------------------------------------------------------------- noise / fog
  function buildNoise() {
    const size = 256;
    noiseCanvas.width = size; noiseCanvas.height = size;
    const n = noiseCanvas.getContext("2d");
    n.clearRect(0, 0, size, size);
    for (let i = 0; i < 170; i++) {
      const x = Math.random() * size, y = Math.random() * size, r = rand(12, 48);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const g = n.createRadialGradient(x + ox * size, y + oy * size, 0, x + ox * size, y + oy * size, r);
        g.addColorStop(0, "rgba(255,255,255,0.22)"); g.addColorStop(1, "rgba(255,255,255,0)");
        n.fillStyle = g; n.fillRect(x + ox * size - r, y + oy * size - r, r * 2, r * 2);
      }
    }
  }

  function renderFog(t, density, holes, front) {
    const fw = fogCanvas.width, fh = fogCanvas.height, k = fw / W;
    const hy = horizonY() * k;
    const top = hy - (front ? 0.3 : 0.36) * H * k, bottom = hy + (front ? 0.2 : 0.1) * H * k;
    fogCtx.clearRect(0, 0, fw, fh);
    fogCtx.globalCompositeOperation = "source-over";
    fogCtx.globalAlpha = density;
    const speed = front ? 22 : 9, size = 256;
    const off = (t * speed) % size;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = top - size; y < bottom; y += size) {
        for (let x = -size * 2 + ((off * (front ? 1 : 0.6) + pass * 97) % size); x < fw + size; x += size) {
          fogCtx.drawImage(noiseCanvas, x, y + pass * 40);
        }
      }
    }
    fogCtx.globalAlpha = 1;
    fogCtx.globalCompositeOperation = "destination-in";
    const mask = fogCtx.createLinearGradient(0, top, 0, bottom);
    mask.addColorStop(0, "rgba(0,0,0,0)");
    mask.addColorStop(front ? 0.3 : 0.4, "rgba(0,0,0,1)");
    mask.addColorStop(front ? 0.75 : 0.85, "rgba(0,0,0,1)");
    mask.addColorStop(1, "rgba(0,0,0,0)");
    fogCtx.fillStyle = mask; fogCtx.fillRect(0, 0, fw, fh);
    if (holes && holes.length) {
      fogCtx.globalCompositeOperation = "destination-out";
      for (const h of holes) {
        const g = fogCtx.createRadialGradient(h.x * k, h.y * k, 0, h.x * k, h.y * k, h.r * k);
        g.addColorStop(0, `rgba(0,0,0,${h.a})`); g.addColorStop(0.6, `rgba(0,0,0,${h.a * 0.7})`); g.addColorStop(1, "rgba(0,0,0,0)");
        fogCtx.fillStyle = g; fogCtx.fillRect(0, 0, fw, fh);
      }
    }
    fogCtx.globalCompositeOperation = "source-atop";
    fogCtx.fillStyle = front ? "#d3dcdf" : "#e6edef";
    fogCtx.fillRect(0, 0, fw, fh);
    fogCtx.globalCompositeOperation = "source-over";
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    fogCanvas.width = Math.max(2, Math.round(W / 2)); fogCanvas.height = Math.max(2, Math.round(H / 2));
    if (!G.aim.active) { G.aim.x = W * 0.7; G.aim.y = H * 0.42; }
  }

  // ---------------------------------------------------------------- leviathan
  function spawnLeviathan() {
    const hp = 140 + (G.wave - 1) * 60;
    G.lev = {
      hp, maxHp: hp, state: "lurk", timer: 2.5, x: 0.78, dir: -1, scale: 0.85, targetScale: 0.85,
      raise: 0, targetRaise: 0.1, mouth: 0, targetMouth: 0, lean: 0, targetLean: 0,
      plateGlow: 0.15, targetGlow: 0.15, eyeGlow: 0, plates: Array.from({ length: PLATES }, () => ({ alive: true, flash: 0 })),
      mouthHits: 0, phase: "", sink: 0, alpha: 1, spout: 0, zones: null, staggered: false,
    };
  }

  function updateLeviathan(dt, t) {
    const L = G.lev; if (!L) return;
    L.timer -= dt;
    for (const p of L.plates) p.flash = Math.max(0, p.flash - dt * 4);
    L.scale += (L.targetScale - L.scale) * Math.min(1, dt * 2.5);
    L.raise += (L.targetRaise - L.raise) * Math.min(1, dt * 3);
    L.mouth += (L.targetMouth - L.mouth) * Math.min(1, dt * 6);
    L.lean += (L.targetLean - L.lean) * Math.min(1, dt * 3);
    L.plateGlow += (L.targetGlow - L.plateGlow) * Math.min(1, dt * 3);
    const wantEye = L.state === "charge" && L.phase === "telegraph" ? 1 : 0;
    L.eyeGlow += (wantEye - L.eyeGlow) * Math.min(1, dt * 4);
    L.spout = Math.max(0, L.spout - dt);

    switch (L.state) {
      case "lurk": {
        L.x += L.dir * (0.025 + G.wave * 0.004) * dt;
        if (L.x < 0.52) { L.x = 0.52; L.dir = 1; }
        if (L.x > 0.96) { L.x = 0.96; L.dir = -1; }
        L.targetScale = 0.85; L.targetRaise = 0.1; L.targetMouth = 0; L.targetGlow = 0.15;
        if (L.timer <= 0) {
          L.state = "surface"; L.timer = 4.5 + Math.random() * 2.5;
          L.targetScale = 1.0 + G.wave * 0.03; L.targetRaise = 0.5; L.targetGlow = 1;
          for (const p of L.plates) p.alive = true;
          Sound.rise();
        }
        break;
      }
      case "surface": {
        L.x += L.dir * 0.012 * dt;
        if (L.x < 0.5 || L.x > 0.96) L.dir *= -1;
        L.targetRaise = 0.5 + Math.sin(t * 0.9) * 0.15;
        if (Math.random() < dt * 0.15) L.spout = 1;
        if (!G.demo && Math.random() < dt * (0.05 + G.wave * 0.02)) spawnHatchling();
        if (L.timer <= 0) {
          if (!G.demo && Math.random() < 0.35 + G.wave * 0.05) {
            L.state = "charge"; L.phase = "telegraph"; L.timer = 1.3; L.mouthHits = 0; Sound.growl();
          } else {
            L.state = "roar"; L.timer = 2.2; L.targetMouth = 1; L.targetRaise = 1; Sound.roar(); addShake(6);
            if (!G.demo) { const n = 1 + Math.floor(G.wave / 2); for (let i = 0; i < n; i++) spawnHatchling(); }
          }
        }
        break;
      }
      case "roar": {
        L.targetMouth = 1; L.targetRaise = 1;
        addShake(0.6);
        if (L.timer <= 0) { L.state = "surface"; L.timer = 3 + Math.random() * 2; L.targetMouth = 0; L.targetRaise = 0.5; }
        break;
      }
      case "charge": {
        if (L.phase === "telegraph") {
          L.targetLean = -0.4; L.targetMouth = 0.3; L.targetRaise = 0.3;
          if (L.timer <= 0) {
            L.phase = "surge"; L.timer = 1.5; L.targetMouth = 1; L.targetLean = 0.6;
            L.targetScale = 1.0 + G.wave * 0.03 + 0.5; Sound.roar();
          }
        } else if (L.phase === "surge") {
          L.x += (0.40 - L.x) * Math.min(1, dt * 2.2);
          L.targetRaise = 0.8;
          if (L.timer <= 0) {
            const s = L.scale * H * 0.2, cx = L.x * W, cy = horizonY() + H * 0.03;
            if (L.mouthHits >= 2) {
              L.state = "stagger"; L.phase = ""; L.timer = 2.6; L.staggered = true;
              L.targetLean = -0.2; L.targetRaise = 0.2; L.targetMouth = 0.8; L.targetGlow = 1;
              addScore(1000, { x: cx - 1.1 * s, y: cy - 1.3 * s });
              message("STAGGERED!", "Mouth hits: " + L.mouthHits + "  Â·  +1000", 1.6);
              Sound.stagger(); addShake(10);
            } else {
              damagePier(12 + G.wave * 2, "THE LEVIATHAN SLAMS THE PIER");
              Sound.thud(); addShake(28); splash(cx - 1.5 * s, cy, 40);
              L.state = "retreat"; L.phase = ""; L.timer = 2.2;
            }
          }
        }
        break;
      }
      case "stagger": {
        L.targetMouth = 0.8;
        if (L.timer <= 0) { L.staggered = false; L.state = "retreat"; L.timer = 2.2; }
        break;
      }
      case "retreat": {
        L.x += (0.80 - L.x) * Math.min(1, dt * 1.5);
        L.targetScale = 0.7; L.targetRaise = 0; L.targetMouth = 0; L.targetLean = 0; L.targetGlow = 0.2;
        if (L.timer <= 0) { L.state = "lurk"; L.timer = 2 + Math.random() * 2; }
        break;
      }
      case "dying": {
        L.sink += dt * 0.6; L.alpha = Math.max(0, 1 - L.sink);
        L.targetRaise = 0; L.targetMouth = 0.4; L.targetGlow = 0;
        if (L.sink >= 1.4) {
          G.lev = null; G.waveTimer = 2.5;
          G.integrity = Math.min(100, G.integrity + 10);
          message("LEVIATHAN DOWN", "Pier repaired +10", 2);
        }
        break;
      }
    }
  }

  function damageLeviathan(amount, pos) {
    const L = G.lev; if (!L || L.state === "dying") return;
    L.hp -= amount * (L.staggered ? 2 : 1);
    if (L.hp <= 0) {
      L.hp = 0; L.state = "dying"; L.sink = 0; L.staggered = false;
      const s = L.scale * H * 0.2, cx = L.x * W, cy = horizonY() + H * 0.03;
      Sound.roar(); Sound.splash(); addShake(14); splash(cx, cy, 60);
      addScore(500 * G.wave, { x: cx, y: cy - s });
    }
  }

  function revealFor(L) {
    if (L.state === "dying") return Math.max(0.3, L.alpha);
    const s = L.scale * H * 0.2, cx = L.x * W, cy = horizonY() + H * 0.03 - 0.5 * s;
    let boost = 0;
    for (const h of G.holes) {
      const d = Math.hypot(h.x - cx, h.y - cy);
      boost += Math.max(0, 1 - d / (h.r * 1.5)) * h.a * 0.75;
    }
    const charge = L.state === "charge" && L.phase !== "telegraph" ? 0.35 : 0;
    const base = L.state === "lurk" ? 0.1 : 0.3;
    return clamp(base + (1 - G.fog) * 0.45 + boost + charge + L.raise * 0.1, 0.06, 1);
  }

  function drawLeviathan(L, reveal, t) {
    const s = L.scale * H * 0.2 * (1 + 0.01 * Math.sin(t * 1.4));
    const cx = L.x * W, cy = horizonY() + H * 0.03;
    const raise = L.raise, lean = L.lean, mouth = L.mouth;
    const hx = -1.05 - lean * 0.35, hy = -1.35 - raise * 0.45;
    const dark = "#152226", mid = "#1f3238", light = "#2c454c";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.globalAlpha = reveal * L.alpha;
    if (supportsFilter) ctx.filter = reveal < 0.95 ? `blur(${((1 - reveal) * 5).toFixed(1)}px)` : "none";
    ctx.lineCap = "round"; ctx.lineJoin = "round";

    // One continuous silhouette: tail -> humped back -> shoulder -> thick neck -> head.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(2.9, -0.05);
    ctx.quadraticCurveTo(2.4, -0.02, 2.1, -0.2);
    ctx.quadraticCurveTo(1.9, -0.75, 1.2, -0.95);
    ctx.quadraticCurveTo(0.6, -1.1, 0.1, -0.95);
    ctx.quadraticCurveTo(-0.35, -0.85, -0.55, -1.05 - raise * 0.2);
    ctx.quadraticCurveTo(-0.95, -1.25 - raise * 0.25, hx + 0.3, hy - 0.05);
    ctx.lineTo(hx + 0.35, hy + 0.3);
    ctx.quadraticCurveTo(-0.45, -0.7 - raise * 0.1, -0.2, -0.4);
    ctx.quadraticCurveTo(0.2, -0.1, 0.9, 0.0);
    ctx.quadraticCurveTo(1.8, 0.1, 2.4, 0.1);
    ctx.closePath(); ctx.fill();
    // tail fin
    ctx.beginPath();
    ctx.moveTo(2.5, -0.15); ctx.lineTo(3.15, -0.5); ctx.lineTo(3.0, -0.1); ctx.lineTo(3.2, 0.15); ctx.lineTo(2.5, 0.1);
    ctx.closePath(); ctx.fill();
    // belly highlight
    ctx.fillStyle = mid;
    ctx.beginPath(); ctx.ellipse(0.9, -0.3, 0.9, 0.22, -0.05, 0, Math.PI * 2); ctx.fill();
    // forelimbs
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.ellipse(-0.05, -0.2, 0.26, 0.13, 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0.4, -0.15, 0.22, 0.12, 0.45, 0, Math.PI * 2); ctx.fill();

    // Dorsal plates grow out of the back curve (same curve as the silhouette).
    const platePts = [];
    for (let i = 0; i < PLATES; i++) {
      const p = L.plates[i], u = i / (PLATES - 1);
      const lx = 1.55 - u * 1.95;
      const ly = -0.95 - 0.12 * Math.sin(u * Math.PI) - (u > 0.8 ? (u - 0.8) * 1.2 : 0);
      const h = 0.2 + 0.22 * Math.abs(Math.sin(i * 1.9 + 0.4)) * (1 - u * 0.35);
      ctx.fillStyle = !p.alive ? "#0d1517" : p.flash > 0 ? "#e8fbff" : light;
      ctx.beginPath(); ctx.moveTo(lx - 0.11, ly + 0.12); ctx.lineTo(lx + 0.11, ly + 0.12); ctx.lineTo(lx + 0.04, ly - h); ctx.closePath(); ctx.fill();
      platePts.push({ x: cx + lx * s, y: cy + (ly - h * 0.5) * s, r: 0.16 * s, plate: p });
    }

    // Lower jaw (rotates open around the hinge).
    ctx.save();
    ctx.translate(hx + 0.05, hy + 0.22); ctx.rotate(mouth * 0.75);
    ctx.fillStyle = mid;
    ctx.beginPath(); ctx.moveTo(0.1, 0); ctx.lineTo(-0.5, 0.02); ctx.quadraticCurveTo(-0.62, 0.1, -0.5, 0.2); ctx.lineTo(0.1, 0.18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#dfe6d8";
    for (let i = 0; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo(-0.5 + i * 0.11, 0.02); ctx.lineTo(-0.455 + i * 0.11, -0.08); ctx.lineTo(-0.41 + i * 0.11, 0.02); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    if (mouth > 0.05) {
      ctx.fillStyle = "#4a1518";
      ctx.beginPath(); ctx.moveTo(hx - 0.5, hy + 0.12);
      ctx.quadraticCurveTo(hx - 0.2, hy + 0.2 + mouth * 0.4, hx + 0.15, hy + 0.22);
      ctx.lineTo(hx + 0.15, hy + 0.05); ctx.closePath(); ctx.fill();
      const g = ctx.createRadialGradient(hx - 0.25, hy + 0.2 + mouth * 0.18, 0, hx - 0.25, hy + 0.2 + mouth * 0.18, 0.32);
      g.addColorStop(0, "rgba(255,170,90,0.95)"); g.addColorStop(1, "rgba(255,120,60,0)");
      ctx.fillStyle = g; ctx.fillRect(hx - 0.7, hy - 0.15, 1.0, 0.8);
    }
    // Heavy skull and snout
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(hx + 0.35, hy - 0.1);
    ctx.quadraticCurveTo(hx + 0.1, hy - 0.42, hx - 0.25, hy - 0.3);
    ctx.quadraticCurveTo(hx - 0.6, hy - 0.2, hx - 0.62, hy + 0.02);
    ctx.lineTo(hx - 0.5, hy + 0.12);
    ctx.lineTo(hx + 0.3, hy + 0.14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#dfe6d8";
    for (let i = 0; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo(hx - 0.52 + i * 0.11, hy + 0.12); ctx.lineTo(hx - 0.475 + i * 0.11, hy + 0.21); ctx.lineTo(hx - 0.43 + i * 0.11, hy + 0.12); ctx.closePath(); ctx.fill();
    }
    // Eye: small, cold, set back under the brow.
    ctx.fillStyle = L.eyeGlow > 0.5 ? "#ff5a3c" : "#bff3ff";
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.ellipse(hx - 0.12, hy - 0.08, 0.035, 0.025, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
    L.zones = {
      plates: platePts,
      mouth: { x: cx + (hx - 0.25) * s, y: cy + (hy + 0.2 + mouth * 0.18) * s, r: 0.24 * s },
      body: { x: cx + 0.9 * s, y: cy - 0.45 * s, rx: 1.2 * s, ry: 0.55 * s },
      head: { x: cx + (hx - 0.12) * s, y: cy + (hy - 0.08) * s },
    };
  }

  function drawGlowOverlay(L, t) {
    if (!L.zones || L.state === "dying") return;
    const pulse = 0.75 + 0.25 * Math.sin(t * 3);
    const reveal = revealFor(L);
    for (const p of L.zones.plates) {
      if (!p.plate.alive) continue;
      const a = L.plateGlow * (0.2 + 0.5 * reveal) * pulse, r = Math.max(18, p.r * 2.2);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, `rgba(160,240,255,${a.toFixed(3)})`); g.addColorStop(1, "rgba(160,240,255,0)");
      ctx.fillStyle = g; ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    if (L.mouth > 0.3 && L.zones.mouth) {
      const m = L.zones.mouth, a = L.mouth * 0.6 * pulse, r = m.r * 2.4;
      const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
      g.addColorStop(0, `rgba(255,170,90,${a.toFixed(3)})`); g.addColorStop(1, "rgba(255,120,60,0)");
      ctx.fillStyle = g; ctx.fillRect(m.x - r, m.y - r, r * 2, r * 2);
    }
    if (L.eyeGlow > 0.1 && L.zones.head) {
      const h = L.zones.head, a = L.eyeGlow * 0.8, r = Math.max(14, 0.12 * L.scale * H * 0.2);
      const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, r * 1.6);
      g.addColorStop(0, `rgba(255,80,50,${a.toFixed(3)})`); g.addColorStop(1, "rgba(255,80,50,0)");
      ctx.fillStyle = g; ctx.fillRect(h.x - r * 2, h.y - r * 2, r * 4, r * 4);
    }
  }

  // ---------------------------------------------------------------- hatchlings
  function spawnHatchling() {
    G.hatchlings.push({ lane: rand(0.25, 0.75), phase: "climb", t: 0, u: 0, hp: G.wave >= 4 ? 2 : 1, seed: Math.random() * 10, dead: false });
  }

  function hatchlingPos(h) {
    const hy = horizonY(), nearR = { x: 0.80 * W, y: H * 1.12 }, farR = { x: 0.415 * W, y: hy + H * 0.012 };
    const base = lerpP(nearR, farR, h.lane);
    if (h.phase === "climb") {
      const u = h.t / CLIMB;
      return { x: base.x + 0.01 * W, y: lerp(base.y + H * 0.18, base.y - H * 0.02, u), scale: lerp(1.1, 0.9, u) * (H / 900) };
    }
    const target = { x: 0.26 * W, y: hy + H * 0.03 };
    const p = lerpP(base, target, h.u);
    return { x: p.x, y: p.y, scale: lerp(0.9, 0.25, h.u) * (H / 900) };
  }

  function updateHatchlings(dt) {
    for (const h of G.hatchlings) {
      if (h.phase === "climb") { h.t += dt; if (h.t >= CLIMB) { h.phase = "walk"; h.u = 0; } }
      else { h.u += dt * (0.055 + G.wave * 0.006); if (h.u >= 1) { h.dead = true; damagePier(6, "HATCHLINGS REACH THE PAVILION"); Sound.hit(); } }
    }
    G.hatchlings = G.hatchlings.filter((h) => !h.dead);
  }

  function drawHatchling(h, t) {
    const pos = hatchlingPos(h);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(pos.scale, pos.scale);
    const bob = Math.sin(t * 10 + h.seed) * 1.5;
    ctx.strokeStyle = "#10191c"; ctx.lineWidth = 2.5; ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const lx = -8 + i * 5.5, sw = Math.sin(t * 12 + i * 1.6 + h.seed) * 4;
      ctx.beginPath(); ctx.moveTo(lx, 2); ctx.lineTo(lx + sw, 9); ctx.stroke();
    }
    ctx.fillStyle = "#10191c";
    ctx.beginPath(); ctx.ellipse(0, bob, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-11, bob - 2, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, bob - 5); ctx.lineTo(-4, bob - 10); ctx.lineTo(-2, bob - 5);
    ctx.moveTo(0, bob - 6); ctx.lineTo(2, bob - 11); ctx.lineTo(4, bob - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffd36b"; ctx.shadowColor = "#ffd36b"; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(-13, bob - 3, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  // ---------------------------------------------------------------- player actions
  function hitTest(x, y) {
    for (const h of G.hatchlings) {
      const p = hatchlingPos(h), r = 16 * p.scale + 6;
      if (dist2(x, y, p.x, p.y) < r * r) return { type: "hatchling", h, x: p.x, y: p.y };
    }
    const L = G.lev;
    if (!L || L.state === "dying" || !L.zones) return null;
    const Z = L.zones;
    if (L.mouth > 0.5 && dist2(x, y, Z.mouth.x, Z.mouth.y) < Z.mouth.r * Z.mouth.r) return { type: "mouth", x: Z.mouth.x, y: Z.mouth.y };
    for (const p of Z.plates) if (p.plate.alive && dist2(x, y, p.x, p.y) < p.r * p.r) return { type: "plate", p, x: p.x, y: p.y };
    const dx = (x - Z.body.x) / Z.body.rx, dy = (y - Z.body.y) / Z.body.ry;
    if (dx * dx + dy * dy < 1) return { type: "body", x, y };
    return null;
  }

  function startReload() {
    if (G.reload > 0 || G.ammo === G.maxAmmo) return;
    G.reload = RELOAD; Sound.reload();
  }

  function fire() {
    if (G.state !== "playing" || G.reload > 0 || G.fireCd > 0) return;
    if (G.ammo <= 0) { startReload(); return; }
    G.ammo--; G.fireCd = 0.16; G.muzzle = 0.08; Sound.shot();
    const { x, y } = G.aim, pv = pivot();
    G.tracers.push({ x0: pv.x, y0: pv.y, x1: x, y1: y, life: 0.12 });
    const hit = hitTest(x, y);
    if (!hit) { G.combo = 1; G.comboTimer = 0; return; }
    G.hitMark = 0.25; G.hitMarkPos = { x: hit.x, y: hit.y };
    if (hit.type === "hatchling") {
      hit.h.hp--;
      if (hit.h.hp <= 0) {
        hit.h.dead = true; addScore(50, hit); bumpCombo(); Sound.squish();
        sparks(hit.x, hit.y, 10, "120,200,160");
      } else Sound.hit();
    } else if (hit.type === "plate") {
      hit.p.plate.alive = false; hit.p.plate.flash = 1;
      damageLeviathan(8 + G.wave, hit); addScore(100, hit); bumpCombo(); Sound.ping();
      sparks(hit.x, hit.y, 12, "160,240,255");
      G.flares = Math.min(G.maxFlares, G.flares + 1);
      const L = G.lev;
      if (L && L.plates.every((p) => !p.alive)) {
        addScore(500, hit); message("ALL PLATES SHATTERED", "+500  Â·  it is furious", 1.6);
        L.state = "roar"; L.timer = 2.2; L.targetMouth = 1; L.targetRaise = 1; Sound.roar();
      }
    } else if (hit.type === "mouth") {
      const L = G.lev;
      L.mouthHits++;
      damageLeviathan(22 + G.wave * 2, hit); addScore(300, hit); bumpCombo(); Sound.hit();
      sparks(hit.x, hit.y, 14, "255,170,90");
    } else {
      damageLeviathan(3 * revealFor(G.lev), hit); addScore(10, hit); Sound.hit();
    }
    if (G.ammo === 0) startReload();
  }

  function launchFlare() {
    if (G.state !== "playing" || G.flares <= 0) return;
    G.flares--; Sound.flare();
    const pv = pivot();
    G.flareShots.push({ x: pv.x, y: pv.y, tx: G.aim.x, ty: G.aim.y, t: 0, dur: 0.55, done: false });
  }

  function addScore(base, pos) {
    const pts = base * G.combo;
    G.score += pts;
    if (pos) G.floats.push({ x: pos.x, y: pos.y, text: "+" + pts + (G.combo > 1 ? " x" + G.combo : ""), life: 1.1, color: G.combo > 1 ? "#ffd36b" : "#d6dfe2" });
  }
  function bumpCombo() { G.combo = Math.min(9, G.combo + 1); G.comboTimer = 1.8; }
  function addShake(n) { if (!reducedMotion) G.shake = Math.min(40, G.shake + n); }
  function message(main, sub, dur) { G.msg = { main, sub: sub || "", life: dur, max: dur }; }

  function damagePier(amount, label) {
    G.integrity = Math.max(0, G.integrity - amount);
    G.damageFlash = 1;
    message(label, "-" + amount + " integrity", 1.4);
    if (G.integrity <= 0) gameOver();
  }

  function splash(x, y, n) {
    for (let i = 0; i < n; i++) G.particles.push({ x: x + rand(-20, 20), y, vx: rand(-160, 160), vy: rand(-420, -120), g: 600, life: rand(0.5, 1.1), max: 1.1, size: rand(2, 5), color: "220,240,245", type: "water" });
  }
  function sparks(x, y, n, color) {
    for (let i = 0; i < n; i++) G.particles.push({ x, y, vx: rand(-200, 200), vy: rand(-200, 120), g: 300, life: rand(0.3, 0.7), max: 0.7, size: rand(1.5, 3), color, type: "spark" });
  }

  // ---------------------------------------------------------------- flow
  function resetGame() {
    G.wave = 1; G.score = 0; G.combo = 1; G.comboTimer = 0; G.integrity = 100;
    G.ammo = G.maxAmmo; G.reload = 0; G.fireCd = 0; G.flares = G.maxFlares; G.fogBase = 0.5;
    G.shake = 0; G.msg = null; G.waveTimer = 0; G.damageFlash = 0;
    G.hatchlings = []; G.holes = []; G.tracers = []; G.flareShots = []; G.particles = []; G.floats = [];
    spawnLeviathan();
  }

  function startGame() {
    Sound.init(); Sound.horn();
    G.demo = false; resetGame(); G.state = "playing";
    overlay.hidden = true; hud.hidden = false; document.body.classList.add("playing");
    message("WAVE 1", "Something is moving in the fog", 2.2);
  }

  function gameOver() {
    G.state = "over"; document.body.classList.remove("playing");
    overlay.hidden = false; attractPanel.hidden = true; pausePanel.hidden = true; overPanel.hidden = false;
    const isBest = G.score > G.best;
    if (isBest) { G.best = G.score; try { localStorage.setItem(BEST_KEY, String(G.best)); } catch (e) { /* storage unavailable */ } }
    overStats.textContent = `SCORE ${G.score}  Â·  WAVE ${G.wave}  Â·  BEST ${G.best}` + (isBest ? "  Â·  NEW BEST" : "");
    Sound.thud();
  }

  function nextWave() {
    G.wave += 1;
    G.fogBase = Math.min(0.78, 0.5 + (G.wave - 1) * 0.045);
    spawnLeviathan(); Sound.horn();
    const sub = G.wave === 2 ? "The fog is thickening" : G.wave === 3 ? "It is learning" : "It is angry now";
    message(`WAVE ${G.wave}`, sub, 2.2);
  }

  function setPaused(p) {
    if (p && G.state === "playing") {
      G.state = "paused"; overlay.hidden = false; attractPanel.hidden = true; overPanel.hidden = true; pausePanel.hidden = false;
      document.body.classList.remove("playing");
    } else if (!p && G.state === "paused") {
      G.state = "playing"; overlay.hidden = true; pausePanel.hidden = true; document.body.classList.add("playing");
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  // ---------------------------------------------------------------- update
  function updateEffects(dt) {
    for (const f of G.flareShots) {
      f.t += dt;
      if (f.t >= f.dur) {
        f.done = true;
        G.holes.push({ x: f.tx, y: f.ty, r: W * 0.04, maxR: W * 0.17, life: 6.5, a: 1 });
        Sound.ignite(); sparks(f.tx, f.ty, 18, "255,179,107");
      }
    }
    G.flareShots = G.flareShots.filter((f) => !f.done);
    for (const h of G.holes) { h.r = Math.min(h.maxR, h.r + dt * W * 0.25); h.life -= dt; h.a = clamp(h.life / 1.5, 0, 1); }
    G.holes = G.holes.filter((h) => h.life > 0);
    for (const p of G.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; }
    G.particles = G.particles.filter((p) => p.life > 0);
    for (const s of G.floats) { s.life -= dt; s.y -= 40 * dt; }
    G.floats = G.floats.filter((s) => s.life > 0);
    for (const tr of G.tracers) tr.life -= dt;
    G.tracers = G.tracers.filter((tr) => tr.life > 0);
    const L = G.lev;
    if (L && L.spout > 0 && Math.random() < dt * 30) {
      const s = L.scale * H * 0.2;
      G.particles.push({ x: L.x * W + 0.9 * s, y: horizonY() + H * 0.03 - 1.0 * s, vx: rand(-30, 30), vy: rand(-220, -120), g: 300, life: rand(0.5, 0.9), max: 0.9, size: rand(2, 4), color: "220,240,245", type: "water" });
    }
  }

  function update(dt, t) {
    G.time = t;
    G.fog = clamp(G.fogBase + 0.1 * Math.sin(t * 0.13) + 0.05 * Math.sin(t * 0.31 + 1), 0.3, 0.92);
    G.shake = Math.max(0, G.shake - dt * 60);
    G.muzzle = Math.max(0, G.muzzle - dt);
    G.hitMark = Math.max(0, G.hitMark - dt);
    G.damageFlash = Math.max(0, G.damageFlash - dt);
    if (G.msg) { G.msg.life -= dt; if (G.msg.life <= 0) G.msg = null; }
    if (G.comboTimer > 0) { G.comboTimer -= dt; if (G.comboTimer <= 0) G.combo = 1; }

    if (G.state === "playing") {
      const sp = 520 * dt;
      if (G.keys.has("ArrowLeft")) G.aim.x -= sp;
      if (G.keys.has("ArrowRight")) G.aim.x += sp;
      if (G.keys.has("ArrowUp")) G.aim.y -= sp;
      if (G.keys.has("ArrowDown")) G.aim.y += sp;
      G.aim.x = clamp(G.aim.x, 0, W); G.aim.y = clamp(G.aim.y, 0, H);
      if (G.fireCd > 0) G.fireCd -= dt;
      if (G.reload > 0) { G.reload -= dt; if (G.reload <= 0) { G.reload = 0; G.ammo = G.maxAmmo; } }
    }
    if (G.state === "playing" || G.state === "attract") {
      updateLeviathan(dt, t);
      updateHatchlings(dt);
      updateEffects(dt);
      if (G.state === "playing" && G.waveTimer > 0) { G.waveTimer -= dt; if (G.waveTimer <= 0) nextWave(); }
    }
    updateHud();
  }

  const cache = {};
  function setText(el, key, v) { if (cache[key] !== v) { cache[key] = v; el.textContent = v; } }
  function updateHud() {
    setText(waveEl, "wave", String(G.wave));
    setText(scoreEl, "score", String(G.score).padStart(6, "0"));
    setText(comboEl, "combo", G.combo > 1 ? "x" + G.combo : "");
    fogBar.style.width = Math.round(G.fog * 100) + "%";
    integrityBar.style.width = G.integrity + "%";
    integrityBar.classList.toggle("low", G.integrity <= 30);
    setText(integrityText, "int", Math.round(G.integrity) + "%");
    const ammoKey = G.ammo + "/" + Math.ceil(G.reload * 10);
    if (cache.ammo !== ammoKey) {
      cache.ammo = ammoKey; ammoEl.innerHTML = "";
      for (let i = 0; i < G.maxAmmo; i++) { const p = document.createElement("i"); p.className = i < G.ammo ? "pip full" : "pip"; ammoEl.append(p); }
      ammoEl.classList.toggle("reloading", G.reload > 0);
    }
    const flKey = String(G.flares);
    if (cache.flares !== flKey) {
      cache.flares = flKey; flaresEl.innerHTML = "";
      for (let i = 0; i < G.maxFlares; i++) { const p = document.createElement("i"); p.className = i < G.flares ? "flare full" : "flare"; flaresEl.append(p); }
    }
    if (G.msg) {
      messageEl.style.opacity = String(clamp(G.msg.life / 0.35, 0, 1));
      setText(msgMain, "main", G.msg.main); setText(msgSub, "sub", G.msg.sub);
    } else messageEl.style.opacity = "0";
  }

  // ---------------------------------------------------------------- render
  function thickLine(N, F, wN, wF, color) {
    const dx = F.x - N.x, dy = F.y - N.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(N.x + nx * wN / 2, N.y + ny * wN / 2); ctx.lineTo(N.x - nx * wN / 2, N.y - ny * wN / 2);
    ctx.lineTo(F.x - nx * wF / 2, F.y - ny * wF / 2); ctx.lineTo(F.x + nx * wF / 2, F.y + ny * wF / 2);
    ctx.closePath(); ctx.fill();
  }

  function drawSky(t, hy) {
    const g = ctx.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, "#6f93ad"); g.addColorStop(0.55, "#a9c0cc"); g.addColorStop(1, "#d6dfe2");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, hy + 2);
    for (let i = 0; i < 9; i++) {
      const cx = (((i * 0.17 + t * 0.004 * (1 + (i % 3))) % 1.2) - 0.1) * W;
      const cy = hy * (0.12 + (i % 4) * 0.17), rx = W * (0.08 + (i % 3) * 0.05), ry = rx * 0.22;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      g.addColorStop(0, "rgba(255,255,255,0.22)"); g.addColorStop(0.6, "rgba(255,255,255,0.1)"); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx); ctx.translate(-cx, -cy);
      ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2); ctx.restore();
    }
  }

  function drawOcean(t, hy) {
    const g = ctx.createLinearGradient(0, hy, 0, H);
    g.addColorStop(0, "#a7bcc1"); g.addColorStop(0.06, "#6d949a"); g.addColorStop(0.35, "#35666e"); g.addColorStop(1, "#1b434b");
    ctx.fillStyle = g; ctx.fillRect(0, hy, W, H - hy);
    ctx.lineWidth = 1;
    for (let i = 1; i < 46; i++) {
      const u = i / 46, y = hy + u * u * (H - hy), seg = 30 + u * 160;
      ctx.strokeStyle = `rgba(255,255,255,${(0.04 + u * 0.09).toFixed(3)})`;
      ctx.beginPath();
      for (let x = -seg; x < W + seg; x += seg) {
        const off = Math.sin(t * 0.9 + i * 1.3 + x * 0.012) * seg * 0.25;
        ctx.moveTo(x + off, y); ctx.quadraticCurveTo(x + off + seg * 0.25, y - 2 - u * 4, x + off + seg * 0.5, y);
      }
      ctx.stroke();
    }
  }

  function drawWaterline(t, hy) {
    const L = G.lev; if (!L) return;
    const s = L.scale * H * 0.2, cx = L.x * W, cy = hy + H * 0.03;
    ctx.save();
    ctx.globalAlpha = 0.9 * L.alpha;
    const g = ctx.createLinearGradient(0, cy - 0.05 * s, 0, cy + 0.35 * s);
    g.addColorStop(0, "#5f8a90"); g.addColorStop(1, "#3a6b72");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(cx - 3.2 * s, cy + 0.35 * s);
    for (let i = 0; i <= 24; i++) {
      const x = cx - 3.2 * s + i * (6.4 * s / 24);
      ctx.lineTo(x, cy - 0.02 * s + Math.sin(t * 2 + i * 0.9) * 0.03 * s);
    }
    ctx.lineTo(cx + 3.2 * s, cy + 0.35 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const x = cx - 3.2 * s + i * (6.4 * s / 24), y = cy - 0.02 * s + Math.sin(t * 2 + i * 0.9) * 0.03 * s;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawPier(t, hy) {
    const nearL = { x: -0.12 * W, y: H * 1.12 }, nearR = { x: 0.80 * W, y: H * 1.12 };
    const farL = { x: 0.185 * W, y: hy + H * 0.012 }, farR = { x: 0.415 * W, y: hy + H * 0.012 };
    const dg = ctx.createLinearGradient(0, farL.y, 0, H);
    dg.addColorStop(0, "#9a968c"); dg.addColorStop(0.3, "#8a7d6b"); dg.addColorStop(1, "#6e6152");
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.moveTo(nearL.x, nearL.y); ctx.lineTo(nearR.x, nearR.y); ctx.lineTo(farR.x, farR.y); ctx.lineTo(farL.x, farL.y); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 1;
    for (let k = 1; k < 16; k++) {
      const a = lerpP(nearL, nearR, k / 16), b = lerpP(farL, farR, k / 16);
      ctx.strokeStyle = "rgba(40,28,20,0.4)";
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let j = 1; j < 24; j++) {
      const u = persp(j / 24), a = lerpP(nearL, farL, u), b = lerpP(nearR, farR, u);
      ctx.strokeStyle = `rgba(40,28,20,${(0.22 + 0.2 * (1 - u)).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // weathered grain: pale streaks and dark knots along the plank direction
    for (let i = 0; i < 90; i++) {
      const v = (i * 0.618) % 1, u = (i * 0.37 + 0.1) % 0.9;
      const p = lerpP(lerpP(nearL, nearR, v), lerpP(farL, farR, v), u);
      const len = (6 + 14 * (1 - u)) * (0.5 + (i % 5) * 0.15);
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.09)" : "rgba(30,20,14,0.12)";
      ctx.fillRect(p.x, p.y, len, 1 + 1.5 * (1 - u));
    }
    for (const [v, u] of PEOPLE) {
      const p = lerpP(lerpP(nearL, nearR, v), lerpP(farL, farR, v), u), h = lerp(H * 0.09, H * 0.012, u);
      ctx.fillStyle = "#1c262a";
      ctx.fillRect(p.x - h * 0.18, p.y - h, h * 0.36, h);
      ctx.beginPath(); ctx.arc(p.x, p.y - h * 1.1, h * 0.15, 0, Math.PI * 2); ctx.fill();
    }
    for (let j = 0; j < 7; j++) {
      const u = persp(j / 7), b = lerpP(nearR, farR, u), w = lerp(22, 5, u), len = lerp(H * 0.22, H * 0.03, u);
      ctx.fillStyle = "#2b2420"; ctx.fillRect(b.x - w / 2, b.y, w, len);
      ctx.fillStyle = `rgba(255,255,255,${(0.18 + 0.12 * Math.sin(t * 2 + j)).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(b.x, b.y + len, w * 1.7, w * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    }
    const hNear = H * 0.42, hFar = H * 0.05;
    for (let j = 0; j <= 9; j++) {
      const u = persp(j / 9), b = lerpP(nearR, farR, u), h = lerp(hNear, hFar, u), w = lerp(16, 3, u);
      ctx.fillStyle = "#e6eaea"; ctx.fillRect(b.x - w / 2, b.y - h, w, h);
      ctx.fillStyle = "rgba(140,90,60,0.55)"; ctx.fillRect(b.x - w / 2, b.y - h * 0.45, w * 0.45, h * 0.2);
    }
    thickLine({ x: nearR.x, y: nearR.y - hNear }, { x: farR.x, y: farR.y - hFar }, 15, 3, "#79bfb7");
    thickLine({ x: nearR.x, y: nearR.y - hNear * 0.62 }, { x: farR.x, y: farR.y - hFar * 0.62 }, 8, 2, "#cfd4d6");
    thickLine({ x: nearR.x, y: nearR.y - hNear * 0.3 }, { x: farR.x, y: farR.y - hFar * 0.3 }, 8, 2, "#cfd4d6");
    const lamp = { x: 0.305 * W, y: hy + H * 0.012 }, lh = H * 0.27;
    ctx.fillStyle = "#dfe3e0"; ctx.fillRect(lamp.x - 4, lamp.y - lh, 8, lh);
    ctx.fillStyle = "#b9c0bd"; ctx.fillRect(lamp.x - 9, lamp.y - H * 0.03, 18, H * 0.03);
    const globeY = lamp.y - lh - H * 0.012;
    const glow = ctx.createRadialGradient(lamp.x, globeY, 0, lamp.x, globeY, H * 0.07);
    glow.addColorStop(0, "rgba(255,250,225,0.55)"); glow.addColorStop(1, "rgba(255,250,225,0)");
    ctx.fillStyle = glow; ctx.fillRect(lamp.x - H * 0.07, globeY - H * 0.07, H * 0.14, H * 0.14);
    ctx.fillStyle = "#f6f1dc"; ctx.beginPath(); ctx.arc(lamp.x, globeY, H * 0.016, 0, Math.PI * 2); ctx.fill();
    const pav = { x: 0.235 * W, y: hy + H * 0.012 }, pw = W * 0.085, ph = H * 0.065;
    ctx.fillStyle = "#ece9df"; ctx.fillRect(pav.x - pw, pav.y - ph, pw * 2, ph);
    ctx.fillStyle = "#2b3a40";
    for (let i = 0; i < 5; i++) {
      const ax = pav.x - pw * 0.8 + i * pw * 0.4;
      ctx.beginPath(); ctx.moveTo(ax - pw * 0.12, pav.y); ctx.lineTo(ax - pw * 0.12, pav.y - ph * 0.55);
      ctx.arc(ax, pav.y - ph * 0.55, pw * 0.12, Math.PI, 0); ctx.lineTo(ax + pw * 0.12, pav.y); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#b5513f";
    ctx.beginPath(); ctx.moveTo(pav.x - pw * 1.12, pav.y - ph); ctx.lineTo(pav.x + pw * 1.12, pav.y - ph);
    ctx.lineTo(pav.x + pw * 0.35, pav.y - ph - H * 0.04); ctx.lineTo(pav.x - pw * 0.35, pav.y - ph - H * 0.04); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8f3d30"; ctx.fillRect(pav.x - pw * 1.12, pav.y - ph - 2, pw * 2.24, 3);
    ctx.fillStyle = "#ece9df"; ctx.fillRect(pav.x - pw * 0.12, pav.y - ph - H * 0.055, pw * 0.24, H * 0.016);
    ctx.fillStyle = "#b5513f"; ctx.beginPath(); ctx.arc(pav.x, pav.y - ph - H * 0.055, pw * 0.14, Math.PI, 0); ctx.fill();
    const hz = ctx.createLinearGradient(0, hy - H * 0.12, 0, hy + H * 0.12);
    hz.addColorStop(0, `rgba(214,223,226,${(G.fog * 0.5).toFixed(3)})`); hz.addColorStop(1, "rgba(214,223,226,0)");
    ctx.fillStyle = hz; ctx.fillRect(0, hy - H * 0.12, W, H * 0.24);
  }

  function drawFlareShots() {
    for (const f of G.flareShots) {
      const u = f.t / f.dur, x = lerp(f.x, f.tx, u), y = lerp(f.y, f.ty, u) - Math.sin(Math.PI * u) * H * 0.12;
      ctx.save(); ctx.fillStyle = "#ffd9a0"; ctx.shadowColor = "#ff9d5c"; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    for (const h of G.holes) {
      const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.r * 0.8);
      g.addColorStop(0, `rgba(255,170,90,${(0.35 * h.a).toFixed(3)})`); g.addColorStop(1, "rgba(255,120,60,0)");
      ctx.fillStyle = g; ctx.fillRect(h.x - h.r, h.y - h.r, h.r * 2, h.r * 2);
      ctx.fillStyle = `rgba(255,230,180,${h.a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(h.x, h.y, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawParticles(type) {
    for (const p of G.particles) {
      if (p.type !== type) continue;
      ctx.fillStyle = `rgba(${p.color},${clamp(p.life / p.max, 0, 1).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawTracers() {
    for (const tr of G.tracers) {
      ctx.strokeStyle = `rgba(255,230,180,${(tr.life / 0.12 * 0.9).toFixed(3)})`;
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tr.x0, tr.y0); ctx.lineTo(tr.x1, tr.y1); ctx.stroke();
    }
  }

  function drawFloats() {
    ctx.save();
    ctx.font = "700 16px 'Cascadia Mono', Consolas, monospace";
    ctx.textAlign = "center";
    for (const s of G.floats) {
      ctx.globalAlpha = clamp(s.life, 0, 1);
      ctx.fillStyle = s.color; ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 4;
      ctx.fillText(s.text, s.x, s.y);
    }
    ctx.restore();
  }

  function drawCannon() {
    const pv = pivot(), a = Math.atan2(G.aim.y - pv.y, G.aim.x - pv.x), len = H * 0.17;
    const ex = pv.x + Math.cos(a) * len, ey = pv.y + Math.sin(a) * len;
    const mx = pv.x + Math.cos(a) * len * 0.55, my = pv.y + Math.sin(a) * len * 0.55;
    // mount: a teal-painted steel yoke on the railing
    ctx.fillStyle = "#1f3a3d";
    ctx.beginPath(); ctx.ellipse(pv.x, pv.y + H * 0.03, H * 0.1, H * 0.045, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2a4a4e";
    ctx.beginPath(); ctx.ellipse(pv.x, pv.y + H * 0.01, H * 0.06, H * 0.03, 0, 0, Math.PI * 2); ctx.fill();
    // barrel: dark steel with a teal band and a flared muzzle
    thickLine(pv, { x: ex, y: ey }, H * 0.05, H * 0.036, "#2a3136");
    thickLine({ x: mx, y: my }, { x: ex, y: ey }, H * 0.04, H * 0.038, "#7fc4bd");
    thickLine({ x: pv.x + Math.cos(a) * len * 0.9, y: pv.y + Math.sin(a) * len * 0.9 }, { x: ex, y: ey }, H * 0.05, H * 0.06, "#1c2226");
    // harpoon tip peeking out of the muzzle
    ctx.fillStyle = "#c9ced0";
    ctx.beginPath(); ctx.arc(ex + Math.cos(a) * 4, ey + Math.sin(a) * 4, 3, 0, Math.PI * 2); ctx.fill();
    if (G.muzzle > 0) {
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, H * 0.07);
      g.addColorStop(0, `rgba(255,230,170,${(G.muzzle / 0.08).toFixed(3)})`); g.addColorStop(1, "rgba(255,170,90,0)");
      ctx.fillStyle = g; ctx.fillRect(ex - H * 0.07, ey - H * 0.07, H * 0.14, H * 0.14);
    }
  }

  function drawCrosshair() {
    if (G.state !== "playing") return;
    const { x, y } = G.aim, hot = hitTest(x, y);
    ctx.save();
    ctx.strokeStyle = hot ? "#ffd36b" : "#9fe3dc"; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.95;
    const r = hot ? 11 : 13;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r - 7, y); ctx.lineTo(x - r + 3, y); ctx.moveTo(x + r - 3, y); ctx.lineTo(x + r + 7, y);
    ctx.moveTo(x, y - r - 7); ctx.lineTo(x, y - r + 3); ctx.moveTo(x, y + r - 3); ctx.lineTo(x, y + r + 7);
    ctx.stroke();
    if (G.reload > 0) {
      ctx.beginPath(); ctx.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - G.reload / RELOAD)); ctx.stroke();
    }
    if (G.hitMark > 0 && G.hitMarkPos) {
      ctx.globalAlpha = G.hitMark / 0.25; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(G.hitMarkPos.x - 8, G.hitMarkPos.y - 8); ctx.lineTo(G.hitMarkPos.x + 8, G.hitMarkPos.y + 8);
      ctx.moveTo(G.hitMarkPos.x + 8, G.hitMarkPos.y - 8); ctx.lineTo(G.hitMarkPos.x - 8, G.hitMarkPos.y + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawVignette() {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, "rgba(10,20,25,0)"); g.addColorStop(1, "rgba(10,20,25,0.5)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (G.damageFlash > 0) { ctx.fillStyle = `rgba(200,50,40,${(G.damageFlash * 0.35).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  }

  function render(t) {
    ctx.clearRect(0, 0, W, H);
    const hy = horizonY();
    ctx.save();
    if (G.shake > 0.2) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
    drawSky(t, hy);
    renderFog(t, Math.min(1, G.fog * 1.8), [], false); ctx.drawImage(fogCanvas, 0, 0, W, H);
    drawOcean(t, hy);
    if (G.lev) drawLeviathan(G.lev, revealFor(G.lev), t);
    drawParticles("water");
    drawWaterline(t, hy);
    drawPier(t, hy);
    for (const h of G.hatchlings) drawHatchling(h, t);
    renderFog(t, G.fog * 0.8, G.holes, true); ctx.drawImage(fogCanvas, 0, 0, W, H);
    if (G.lev) drawGlowOverlay(G.lev, t);
    drawFlareShots();
    drawParticles("spark");
    drawTracers();
    drawFloats();
    drawCannon();
    ctx.restore();
    drawCrosshair();
    drawVignette();
  }

  // ---------------------------------------------------------------- input
  window.addEventListener("mousemove", (e) => { G.aim.x = e.clientX; G.aim.y = e.clientY; G.aim.active = true; });
  canvas.addEventListener("mousedown", (e) => { if (e.button === 0) fire(); });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  let touch = null;
  canvas.addEventListener("touchstart", (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    G.aim.x = t.clientX; G.aim.y = t.clientY; G.aim.active = true;
    touch = { x: t.clientX, y: t.clientY, t: performance.now(), moved: false };
  }, { passive: false });
  canvas.addEventListener("touchmove", (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    if (touch && Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > 10) touch.moved = true;
    G.aim.x = t.clientX; G.aim.y = t.clientY;
  }, { passive: false });
  canvas.addEventListener("touchend", (e) => {
    e.preventDefault();
    if (touch && !touch.moved && performance.now() - touch.t < 350) fire();
    touch = null;
  }, { passive: false });

  window.addEventListener("keydown", (e) => {
    const k = e.key;
    if ([" ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(k)) e.preventDefault();
    if (k === "m" || k === "M") { Sound.setMuted(!Sound.muted); return; }
    if (k === "f" || k === "F") { toggleFullscreen(); return; }
    if ((G.state === "attract" || G.state === "over") && (k === "Enter" || k === " ")) { startGame(); return; }
    if (G.state === "playing") {
      if (k === "p" || k === "P" || k === "Escape") { setPaused(true); return; }
      if (k === " ") launchFlare();
      else if (k === "r" || k === "R") startReload();
      else if (k === "Enter") fire();
      G.keys.add(k);
    } else if (G.state === "paused" && ["p", "P", "Escape", "Enter"].includes(k)) setPaused(false);
  });
  window.addEventListener("keyup", (e) => G.keys.delete(e.key));
  window.addEventListener("blur", () => setPaused(true));
  document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });
  window.addEventListener("resize", resize);

  startBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", () => setPaused(false));
  flareBtn.addEventListener("click", (e) => { e.stopPropagation(); launchFlare(); });
  overlay.addEventListener("click", (e) => { if (G.state === "attract" && e.target === overlay) startGame(); });

  // ---------------------------------------------------------------- boot
  resize(); buildNoise();
  G.aim = { x: W * 0.7, y: H * 0.42, active: false };
  spawnLeviathan();
  bestLine.textContent = G.best > 0 ? `BEST SCORE ${G.best}` : "";
  window.__fogLeviathan = G;

  let last = 0;
  function frame(ts) {
    const t = ts / 1000;
    const dt = Math.min(0.05, last ? t - last : 0.016);
    last = t;
    if (G.state !== "paused") update(dt, t);
    render(t);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
