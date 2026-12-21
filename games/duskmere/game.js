/* Duskmere: state, day cycle, combat, townsfolk, HUD and attract mode. */
(function () {
  const DM = window.DM;
  const { M4, world, actors, font, audio, data } = DM;
  const { SWORDS, ARMORS, SHIELDS, POTION, CREATURES, QUESTS, NPCS } = data;

  const view = document.getElementById("view");
  const hudCanvas = document.getElementById("hud");
  const hud = hudCanvas.getContext("2d");
  const probe = document.getElementById("safe");

  let renderer;
  try {
    renderer = new DM.Renderer(view);
  } catch (err) {
    document.getElementById("error").hidden = false;
    document.getElementById("error").textContent = "Duskmere needs a browser with WebGL2. " + err.message;
    return;
  }
  actors.init(renderer);
  const town = world.build(renderer);
  const identity = M4.ident();

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const irand = (a, b) => Math.floor(rand(a, b + 1));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const turnToward = (a, b, k) => a + angleDiff(b, a) * clamp(k, 0, 1);

  // ---------- day cycle ----------
  const PHASES = [
    { id: "day", label: "DAY", len: 150 },
    { id: "twilight", label: "TWILIGHT", len: 35 },
    { id: "night", label: "NIGHT", len: 160 },
    { id: "dawn", label: "DAWN", len: 25 },
  ];
  const CYCLE = PHASES.reduce((a, p) => a + p.len, 0);
  const phaseStart = (id) => {
    let t = 0;
    for (const p of PHASES) { if (p.id === id) return t; t += p.len; }
    return 0;
  };
  function phaseAt(time) {
    let t = time % CYCLE;
    for (let i = 0; i < PHASES.length; i++) {
      if (t < PHASES[i].len) return { ...PHASES[i], index: i, at: t };
      t -= PHASES[i].len;
    }
    return { ...PHASES[0], index: 0, at: 0 };
  }

  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const flat = (list) => new Float32Array(list.flatMap(hex));
  const ENV = {
    day: { palette: flat(["#0c1431", "#242659", "#48397a", "#72508f", "#a66ca6", "#d8a1c5", "#f4d3e3"]),
      warm: flat(["#ffd9c2", "#d9487a", "#fff0b0"]), sun: 0.52, amb: 0.62, night: 0, sky: 0.82, stars: 0, light: [0.55, 0.75, 0.35] },
    twilight: { palette: flat(["#0d0a28", "#2a1b50", "#512869", "#873b7c", "#c35f88", "#ec9791", "#ffd6ae"]),
      warm: flat(["#ffc27a", "#f0456a", "#ffe08a"]), sun: 0.55, amb: 0.44, night: 0.6, sky: 0.74, stars: 0.004, light: [-0.9, 0.24, 0.3] },
    night: { palette: flat(["#060918", "#11163a", "#202457", "#333679", "#53569b", "#8582bd", "#c9c3ee"]),
      warm: flat(["#ffbf80", "#ff4f7b", "#ffe39a"]), sun: 0.24, amb: 0.4, night: 1, sky: 0.2, stars: 0.6, light: [-0.3, 0.7, 0.65] },
    dawn: { palette: flat(["#101235", "#2b2a60", "#534384", "#86609c", "#bd7fac", "#eab0bd", "#ffe2d3"]),
      warm: flat(["#ffd09a", "#e0487a", "#fff0b0"]), sun: 0.45, amb: 0.52, night: 0.2, sky: 0.8, stars: 0.002, light: [0.9, 0.3, 0.2] },
  };
  const mix = (a, b, k) => {
    const out = {};
    for (const key of Object.keys(a)) {
      const x = a[key], y = b[key];
      out[key] = typeof x === "number" ? x + (y - x) * k : Array.from(x, (v, i) => v + (y[i] - v) * k);
    }
    return out;
  };
  function environment(time) {
    const p = phaseAt(time);
    const fade = Math.min(10, p.len * 0.4);
    if (p.at >= fade) return ENV[p.id];
    const prev = PHASES[(p.index + PHASES.length - 1) % PHASES.length];
    return mix(ENV[prev.id], ENV[p.id], p.at / fade);
  }

  // ---------- state ----------
  const SAVE_KEY = "duskmere-save-v1";
  const INN_SPOT = { x: -26.5, z: 6.8 };
  const freshSave = () => ({ gold: 40, score: 0, sword: 0, armor: 0, shield: 0, potions: 1, quest: 0, active: false,
    progress: {}, kills: 0, nights: 0, won: false, hp: 100, time: 8, treasures: 0 });

  let s = freshSave();
  const player = { x: INN_SPOT.x, y: 0, z: INN_SPOT.z, face: Math.PI / 2, moving: 0, step: 0, attack: 0, attackTime: 0.36,
    combo: 0, comboTimer: 0, struck: false, blocking: false, blockTime: 0, roll: 0, rollCool: 0, rollDir: 0, flash: 0, queued: false };
  const cam = { yaw: Math.PI / 2, pitch: 0.46, dist: 7.8, manual: 0 };
  let mode = "attract", paused = false, showMap = false;
  let dialog = null, shop = null, banner = null, endCard = null;
  let enemies = [], loot = [], chests = [], shots = [], floaters = [], toasts = [];
  let npcs = [], spawnTimer = 3, clock = 0, attractClock = 0, hurtFx = 0, lastPhase = "day", shake = 0;
  let vp = M4.ident(), hits = [];

  const maxHp = () => ARMORS[s.armor].hp;
  const readSave = () => {
    try {
      const v = JSON.parse(localStorage.getItem(SAVE_KEY));
      return v && typeof v.gold === "number" ? { ...freshSave(), ...v } : null;
    } catch { return null; }
  };
  const save = () => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* storage may be blocked */ }
  };

  function resetNpcs() {
    npcs = NPCS.map((n, i) => ({ ...n, homeX: n.x, homeZ: n.z, y: world.height(n.x, n.z), phase: i * 1.7, moving: 0, baseFace: n.face, goal: null, rest: 1 }));
  }

  function toast(text, color = "#ffe6f2") {
    toasts.push({ text, color, life: 3.2 });
    if (toasts.length > 4) toasts.shift();
  }
  const announce = (title, sub) => { banner = { title, sub, life: 4 }; };

  function startGame(continued) {
    audio.start();
    s = (continued && readSave()) || freshSave();
    s.hp = clamp(s.hp || maxHp(), 30, maxHp());
    enemies = []; loot = []; chests = []; shots = []; floaters = []; toasts = [];
    dialog = shop = endCard = null;
    paused = showMap = false;
    Object.assign(player, { x: INN_SPOT.x, z: INN_SPOT.z, face: Math.PI / 2, attack: 0, roll: 0, flash: 0, queued: false });
    player.y = world.height(player.x, player.z);
    Object.assign(cam, { yaw: Math.PI / 2, pitch: 0.46 });
    resetNpcs();
    mode = "play";
    lastPhase = phaseAt(s.time).id;
    audio.mood(lastPhase);
    if (lastPhase === "night") startNight();
    announce("DUSKMERE", continued ? "Your watch continues." : "Speak with Mira at the inn, then seek the captain.");
    save();
  }

  // ---------- movement & collision ----------
  function walkable(ox, oz, nx, nz, flies) {
    if (Math.abs(nx) > 112 || Math.abs(nz) > 112) return false;
    if (flies) return true;
    const on = world.bridgeAt(nx, nz), was = world.bridgeAt(ox, oz);
    if (on) return was ? true : Math.abs(on.dx) > 7.6;
    if (was && Math.abs(was.dx) < 7.6) return false;
    return Math.abs(nx - world.riverX(nz)) > 5.7;
  }

  function pushOut(x, z, r, y) {
    for (const c of world.colliders) {
      if (y > c.h) continue;
      if (c.r !== undefined) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), min = c.r + r;
        if (d < min && d > 0.0001) { x = c.x + (dx / d) * min; z = c.z + (dz / d) * min; }
      } else if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) {
        const l = x - (c.x0 - r), rr = c.x1 + r - x, t = z - (c.z0 - r), b = c.z1 + r - z;
        const m = Math.min(l, rr, t, b);
        if (m === l) x = c.x0 - r; else if (m === rr) x = c.x1 + r; else if (m === t) z = c.z0 - r; else z = c.z1 + r;
      }
    }
    return [x, z];
  }

  function moveBody(o, dx, dz, r, flies) {
    let nx = o.x + dx, nz = o.z + dz;
    if (!flies || r < 1) [nx, nz] = pushOut(nx, nz, r, world.height(o.x, o.z) + 0.2);
    if (walkable(o.x, o.z, nx, nz, flies)) { o.x = nx; o.z = nz; }
    else if (walkable(o.x, o.z, nx, o.z, flies)) o.x = nx;
    else if (walkable(o.x, o.z, o.x, nz, flies)) o.z = nz;
    o.y = flies ? Math.max(world.height(o.x, o.z), -0.6) : world.height(o.x, o.z);
  }

  // ---------- input ----------
  const keys = new Set();
  const touch = { move: null, look: null, block: null, active: false };
  let dragging = false;

  function onKey(code) {
    audio.start();
    if (code === "KeyN" && mode !== "attract") return toast(audio.toggle() ? "Sound off" : "Sound on");
    if (mode === "attract") {
      if (code === "Enter" || code === "Space") startGame(!!readSave());
      else if (code === "KeyR") startGame(false);
      return;
    }
    if (endCard) {
      if (code === "Enter" || code === "Space" || code === "KeyE") closeEndCard();
      return;
    }
    if (dialog) return dialogKey(code);
    if (shop) return shopKey(code);
    if (code === "Escape" || code === "KeyP") {
      if (showMap) showMap = false; else paused = !paused;
      return;
    }
    if (paused) {
      if (code === "KeyQ") {
        save();
        mode = "attract";
        paused = false;
        attractClock = 0;
        attractShot = -1;
        chests = []; loot = []; shots = []; floaters = [];
      }
      else if (code === "Enter") paused = false;
      return;
    }
    if (code === "KeyM" || code === "Tab") { showMap = !showMap; return; }
    if (showMap) return;
    if (code === "KeyJ") attack();
    if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") dodge();
    if (code === "KeyE" || code === "Enter") interact();
    if (code === "KeyQ") drink();
  }

  addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (["Space", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) onKey(e.code);
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => { keys.clear(); dragging = false; if (mode === "play") paused = true; });
  addEventListener("contextmenu", (e) => e.preventDefault());

  const toHud = (e) => [e.clientX / pixel, e.clientY / pixel];
  const hitAt = (x, y) => [...hits].reverse().find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
  const busy = () => mode !== "play" || dialog || shop || paused || showMap || endCard;

  hudCanvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.start();
    const [x, y] = toHud(e);
    if (e.pointerType === "touch") touch.active = true;
    const h = hitAt(x, y);
    if (h) {
      if (h.hold) { touch.block = e.pointerId; return; }
      return h.act();
    }
    if (mode === "attract") return startGame(!!readSave());
    if (endCard) return closeEndCard();
    if (dialog) return dialogKey("Enter");
    if (busy()) { if (showMap) showMap = false; return; }
    if (e.pointerType === "touch") {
      const role = x < hudCanvas.width * 0.42 ? "move" : "look";
      touch[role] = { id: e.pointerId, x0: x, y0: y, x, y };
      return;
    }
    if (document.pointerLockElement !== hudCanvas) {
      dragging = true;
      try { hudCanvas.requestPointerLock()?.catch?.(() => {}); } catch { /* drag to look instead */ }
    }
    if (e.button === 0) attack();
    if (e.button === 2) keys.add("MouseBlock");
  });
  addEventListener("pointerup", (e) => {
    if (e.pointerType !== "touch") { dragging = false; if (e.button === 2) keys.delete("MouseBlock"); }
    if (touch.move?.id === e.pointerId) touch.move = null;
    if (touch.look?.id === e.pointerId) touch.look = null;
    if (touch.block === e.pointerId) touch.block = null;
  });
  addEventListener("pointercancel", () => { touch.move = touch.look = touch.block = null; dragging = false; });
  function look(dx, dy) {
    cam.yaw -= dx * 0.0045;
    cam.pitch = clamp(cam.pitch + dy * 0.003, 0.05, 1.1);
    cam.manual = 0.6;
  }
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") {
      const [x, y] = toHud(e);
      if (touch.move?.id === e.pointerId) Object.assign(touch.move, { x, y });
      if (touch.look?.id === e.pointerId) {
        look((x - touch.look.x) * pixel * 1.4, (y - touch.look.y) * pixel);
        Object.assign(touch.look, { x, y });
      }
    } else if (!busy() && (document.pointerLockElement === hudCanvas || dragging)) look(e.movementX, e.movementY);
  });
  addEventListener("wheel", (e) => { cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 0.8, 4, 13); }, { passive: true });
  const releasePointer = () => { keys.delete("MouseBlock"); if (document.pointerLockElement) document.exitPointerLock(); };
  // Esc releases a locked mouse without sending a key event
  document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement && !busy()) paused = true; });

  // ---------- player actions ----------
  function attack() {
    if (busy() || player.roll > 0 || player.blocking) return;
    if (player.attack > 0) { player.queued = true; return; }
    player.combo = player.comboTimer > 0 ? (player.combo + 1) % 3 : 0;
    player.attackTime = player.combo === 2 ? 0.48 : 0.34;
    player.attack = player.attackTime;
    player.struck = false;
    const near = enemies.filter((e) => !e.dead && dist(e, player) < 4.5 + e.def.r)
      .sort((a, b) => dist(a, player) - dist(b, player))[0];
    if (near) player.face = Math.atan2(near.x - player.x, near.z - player.z);
    else if (cam.manual > 0) player.face = cam.yaw;
    audio.sfx("swing");
  }

  function resolveSwing() {
    const reach = 1.7 + SWORDS[s.sword].len;
    for (const e of enemies) {
      if (e.dead || e.age < 0.5) continue;
      const d = dist(e, player);
      if (d > reach + e.def.r) continue;
      if (e.def.fly && e.alt > 1.4) continue;
      const a = Math.atan2(e.x - player.x, e.z - player.z);
      if (d > e.def.r + 0.7 && Math.abs(angleDiff(a, player.face)) > 1.25) continue;
      const dmg = Math.round(SWORDS[s.sword].dmg * (player.combo === 2 ? 1.6 : 1) * rand(0.9, 1.15) * (e.stun > 0 ? 1.35 : 1));
      damageEnemy(e, dmg, a);
    }
  }

  function damageEnemy(e, dmg, angle) {
    e.hp -= dmg;
    e.flash = 0.14;
    e.aggro = true;
    floaters.push({ x: e.x, y: e.y + e.def.r * 2 + 0.8 + (e.alt || 0), z: e.z, text: String(dmg), color: "#fff0f7", life: 0.8 });
    audio.sfx("hit");
    const push = e.def.boss || e.kind === "troll" ? 0.1 : 0.55;
    moveBody(e, Math.sin(angle) * push, Math.cos(angle) * push, e.def.r, e.def.fly || e.kind === "wraith");
    if (!e.def.boss && e.kind !== "troll" && player.combo === 2) { e.windup = 0; e.stun = Math.max(e.stun, 0.5); }
    if (e.hp <= 0) kill(e);
  }

  function drop(x, z, kind, value) {
    const a = rand(0, 6.28);
    const l = { x, z, y: 0, kind, value, vx: Math.sin(a) * rand(1, 3.5), vz: Math.cos(a) * rand(1, 3.5), phase: a, age: 0 };
    l.y = world.height(x, z);
    loot.push(l);
  }

  function kill(e) {
    e.dead = 0.01;
    e.windup = 0;
    const def = e.def;
    s.kills++;
    s.score += def.pts;
    floaters.push({ x: e.x, y: e.y + def.r * 2 + 1.5 + (e.alt || 0), z: e.z, text: "+" + def.pts, color: "#ffe39a", life: 1.3 });
    const gold = irand(def.gold[0], def.gold[1]), coins = def.boss ? 24 : Math.min(7, 2 + Math.floor(gold / 12));
    for (let i = 0; i < coins; i++) drop(e.x, e.z, "coin", Math.floor(gold / coins) + (i < gold % coins ? 1 : 0));
    if (Math.random() < def.gem) for (let i = 0; i < (def.boss ? 6 : 1); i++) drop(e.x, e.z, "gem", 25);
    audio.sfx("die");
    const q = QUESTS[s.quest];
    if (s.active && q?.need[e.kind]) {
      const have = s.progress[e.kind] || 0;
      if (have < q.need[e.kind]) {
        s.progress[e.kind] = have + 1;
        toast(`${def.name} ${have + 1}/${q.need[e.kind]}`, "#ffe39a");
        if (questComplete()) announce("DEED DONE", "Return to Captain Roswen at the castle gate.");
      }
    }
    if (def.boss) {
      s.won = true;
      banner = null;
      endCard = { title: "THE WYRM IS SLAIN", lines: ["Vharos falls among the standing stones.", "Claim your reward from Captain Roswen.", `Renown ${s.score}   Night ${s.nights}`], hint: "Press Enter to keep the watch" };
      releasePointer();
      audio.sfx("fanfare");
    }
    save();
  }

  const questComplete = () => s.active && QUESTS[s.quest] &&
    Object.entries(QUESTS[s.quest].need).every(([k, n]) => (s.progress[k] || 0) >= n);

  function hurtPlayer(amount, from, attacker) {
    if (mode !== "play" || endCard || player.roll > 0.08) return;
    const sh = SHIELDS[s.shield];
    const a = Math.atan2(from.x - player.x, from.z - player.z);
    if (player.blocking && Math.abs(angleDiff(a, player.face)) < 1.3) {
      if (player.blockTime < 0.28) {
        audio.sfx("parry");
        if (attacker) attacker.stun = attacker.def.boss ? 0.8 : 1.7;
        floaters.push({ x: player.x, y: player.y + 2.4, z: player.z, text: "PARRY!", color: "#ffe39a", life: 0.9 });
        return;
      }
      amount *= 1 - sh.block;
      audio.sfx("block");
    } else {
      audio.sfx("hurt");
      player.flash = 0.18;
      hurtFx = 0.5;
      shake = 0.25;
    }
    amount = Math.round(amount * (1 - ARMORS[s.armor].soak));
    if (amount <= 0) return;
    s.hp -= amount;
    floaters.push({ x: player.x, y: player.y + 2.2, z: player.z, text: "-" + amount, color: "#ff6f96", life: 0.8 });
    if (s.hp <= 0) die();
  }

  function die() {
    s.hp = 0;
    const lost = Math.floor(s.gold * 0.25);
    s.gold -= lost;
    endCard = { dead: true, title: "YOU HAVE FALLEN", lines: [`The night takes ${lost} gold.`, "Mira's lantern will find you before dawn."], hint: "Press Enter to wake" };
    releasePointer();
  }

  function closeEndCard() {
    const dead = endCard.dead;
    endCard = null;
    if (!dead) return;
    s.hp = maxHp();
    s.time = phaseStart("dawn") + (Math.floor(s.time / CYCLE)) * CYCLE;
    enemies = []; shots = []; loot = []; chests = [];
    Object.assign(player, { x: INN_SPOT.x, z: INN_SPOT.z, face: Math.PI / 2, attack: 0, roll: 0 });
    player.y = world.height(player.x, player.z);
    cam.yaw = Math.PI / 2;
    save();
  }

  function dodge() {
    if (busy() || player.roll > 0 || player.rollCool > 0) return;
    const [mx, mz] = moveInput();
    player.rollDir = mx || mz ? Math.atan2(mx, mz) : player.face + Math.PI;
    player.face = player.rollDir;
    player.roll = 0.4;
    player.rollCool = 0.75;
    player.attack = 0;
    audio.sfx("swing");
  }

  function drink() {
    if (busy()) return;
    if (!s.potions) { audio.sfx("deny"); return toast("No draughts. Nettle brews them in the square."); }
    if (s.hp >= maxHp()) return toast("You are already whole.");
    s.potions--;
    s.hp = Math.min(maxHp(), s.hp + POTION.heal);
    audio.sfx("drink");
  }

  function nearestInteract() {
    let best = null, bd = 3.5;
    for (const n of npcs) {
      if (!visible(n)) continue;
      const d = dist(n, player);
      if (d < bd) { bd = d; best = { type: "npc", n, label: `E  Speak with ${n.name}` }; }
    }
    for (const c of chests) {
      const d = dist(c, player);
      if (!c.open && d < Math.min(bd, 2.6)) { bd = d; best = { type: "chest", c, label: "E  Open treasure chest" }; }
    }
    return best;
  }

  function interact() {
    if (busy()) return;
    const it = nearestInteract();
    if (!it) return;
    if (it.type === "chest") {
      const gold = irand(35, 70) + s.nights * 8;
      it.c.open = true;
      s.treasures++;
      s.score += 150;
      for (let i = 0; i < 7; i++) drop(it.c.x, it.c.z, "coin", Math.floor(gold / 7) + (i < gold % 7 ? 1 : 0));
      if (Math.random() < 0.55) drop(it.c.x, it.c.z, "gem", 40);
      if (Math.random() < 0.35 && s.potions < POTION.max) { s.potions++; toast("Found a healing draught"); }
      toast("Treasure! +150 renown", "#ffe39a");
      audio.sfx("buy");
      save();
    } else talk(it.n);
  }

  // ---------- townsfolk ----------
  const visible = (n) => mode === "attract" ? true : n.stays || phaseAt(s.time).id !== "night";

  function say(name, role, lines, choices) {
    releasePointer();
    dialog = { name, role, lines, choices: choices || null, i: 0, chars: 0, sel: 0 };
    audio.sfx("talk");
  }

  function talk(n) {
    n.face = Math.atan2(player.x - n.x, player.z - n.z);
    player.face = Math.atan2(n.x - player.x, n.z - player.z);
    const phase = phaseAt(s.time).id;
    const ctx = { ...s, phase, hurt: s.hp < maxHp() };
    const bye = { label: "Farewell", act: () => {} };
    if (n.id === "captain") return talkCaptain(n);
    if (n.shop) {
      if (phase !== "day") return say(n.name, n.role, [phase === "dawn" ? "Not open yet. Give me until the sun is properly up." : "Shutters are coming down. I trade by daylight only."]);
      return say(n.name, n.role, n.lines(ctx), [{ label: "Trade", act: () => openShop(n) }, bye]);
    }
    if (n.inn) {
      const target = phase === "day" ? "twilight" : "dawn";
      return say(n.name, n.role, n.lines(ctx), [{ label: target === "dawn" ? "Sleep until dawn" : "Rest until dusk", act: () => sleep(target) }, bye]);
    }
    if (n.id === "sister") {
      const heal = ctx.hurt && phase === "day";
      if (heal) { s.hp = maxHp(); audio.sfx("drink"); }
      return say(n.name, n.role, n.lines({ ...ctx, hurt: heal }));
    }
    say(n.name, n.role, n.lines(ctx));
  }

  function talkCaptain(n) {
    const q = QUESTS[s.quest];
    if (!q) return say(n.name, n.role, ["The watch is yours as much as mine now.", "The night still breeds. Keep your edge keen."]);
    if (!s.active) return say(n.name, n.role, q.offer, [
      { label: "I accept", act: () => {
        s.active = true; s.progress = {};
        announce(q.title.toUpperCase(), "Deed accepted. Foes walk only at night.");
        audio.sfx("buy"); save();
      } },
      { label: "Not yet", act: () => {} },
    ]);
    if (questComplete()) return say(n.name, n.role, [q.done, `Here. ${q.reward} gold, fairly earned.`], [{ label: "Claim reward", act: () => {
      s.gold += q.reward; s.score += q.pts; s.quest++; s.active = false; s.progress = {};
      toast(`+${q.reward} gold  +${q.pts} renown`, "#ffe39a");
      audio.sfx("fanfare"); save();
    } }]);
    const left = Object.entries(q.need).map(([k, v]) => `${Math.max(0, v - (s.progress[k] || 0))} ${CREATURES[k].name}`).join(", ");
    say(n.name, n.role, [`Still owed to the watch: ${left}.`, phaseAt(s.time).id === "night" ? "Go. The dark will not wait." : "Ready yourself while there is light."]);
  }

  function dialogKey(code) {
    const d = dialog, line = d.lines[d.i];
    const last = d.i === d.lines.length - 1;
    if (code === "Escape") { dialog = null; return; }
    if (d.chars < line.length && (code === "Enter" || code === "KeyE" || code === "Space")) { d.chars = line.length; return; }
    if (last && d.choices) {
      const n = d.choices.length;
      if (code === "ArrowUp" || code === "KeyW") d.sel = (d.sel + n - 1) % n;
      else if (code === "ArrowDown" || code === "KeyS") d.sel = (d.sel + 1) % n;
      else if (/^Digit[1-9]$/.test(code) && +code[5] <= n) choose(+code[5] - 1);
      else if (code === "Enter" || code === "KeyE" || code === "Space") choose(d.sel);
      return;
    }
    if (code === "Enter" || code === "KeyE" || code === "Space") {
      if (last) dialog = null;
      else { d.i++; d.chars = 0; audio.sfx("talk"); }
    }
  }
  function choose(i) {
    const c = dialog.choices[i];
    dialog = null;
    c.act();
  }

  function sleep(target) {
    let t = Math.floor(s.time / CYCLE) * CYCLE + phaseStart(target);
    if (t <= s.time) t += CYCLE;
    s.time = t;
    s.hp = maxHp();
    banner = null;
    toast("You rest and wake restored.");
  }

  // ---------- shop ----------
  function openShop(n) {
    releasePointer();
    shop = { who: n, sel: 0, note: "Choose your wares." };
  }
  function shopItems() {
    const gear = (list, key, label, describe) => list.map((it, i) => ({
      name: it.name, info: describe(it), price: it.price, owned: i <= s[key], equipped: i === s[key], group: label,
      buy: () => {
        const prevMax = maxHp();
        s[key] = i;
        if (key === "armor") s.hp += maxHp() - prevMax;
      },
    })).slice(1);
    if (shop.who.shop === "sword") return gear(SWORDS, "sword", "BLADES", (it) => `Damage ${it.dmg}`);
    if (shop.who.shop === "armor") return [
      ...gear(ARMORS, "armor", "ARMOR", (it) => `Guard ${Math.round(it.soak * 100)}%  Life ${it.hp}`),
      ...gear(SHIELDS, "shield", "SHIELDS", (it) => `Block ${Math.round(it.block * 100)}%`),
    ];
    return [{ name: POTION.name, info: `Restores ${POTION.heal}  Held ${s.potions}/${POTION.max}`, price: POTION.price,
      owned: false, full: s.potions >= POTION.max, buy: () => { s.potions++; } }];
  }
  function buy(i) {
    const it = shopItems()[i];
    if (!it) { shop = null; return; }
    if (it.owned) shop.note = it.equipped ? "You already carry that." : "You carry finer than that.";
    else if (it.full) shop.note = "Your belt holds no more.";
    else if (s.gold < it.price) { shop.note = `You need ${it.price - s.gold} more gold.`; audio.sfx("deny"); }
    else {
      s.gold -= it.price;
      it.buy();
      shop.note = `${it.name} is yours!`;
      audio.sfx("buy");
      save();
    }
  }
  function shopKey(code) {
    const n = shopItems().length + 1;
    if (code === "Escape") shop = null;
    else if (code === "ArrowUp" || code === "KeyW") shop.sel = (shop.sel + n - 1) % n;
    else if (code === "ArrowDown" || code === "KeyS") shop.sel = (shop.sel + 1) % n;
    else if (code === "Enter" || code === "Space") buy(shop.sel);
    else if (/^Digit[1-9]$/.test(code) && +code[5] < n) buy((shop.sel = +code[5] - 1));
  }

  // ---------- night ----------
  function freeSpot(x, z, pad) {
    const dr = Math.abs(x - world.riverX(z));
    if (dr < 8 || Math.abs(x) > 105 || Math.abs(z) > 105) return false;
    if (Math.max(Math.abs(x - world.CASTLE.x), Math.abs(z - world.CASTLE.z)) < 26) return false;
    const [a, b] = pushOut(x, z, pad, world.height(x, z) + 0.2);
    return Math.abs(a - x) < 0.01 && Math.abs(b - z) < 0.01;
  }
  function findSpot(minD, maxD, from, pad = 1) {
    for (let i = 0; i < 80; i++) {
      const a = rand(0, 6.28), d = rand(minD, maxD);
      const x = from.x + Math.sin(a) * d, z = from.z + Math.cos(a) * d;
      if (freeSpot(x, z, pad)) return { x, z };
    }
    return null;
  }

  function spawn(kind, spot) {
    const def = CREATURES[kind];
    const tough = def.boss ? 1 : 1 + Math.max(0, s.nights - 1) * 0.08;
    const e = { kind, def, x: spot.x, z: spot.z, y: world.height(spot.x, spot.z), hp: Math.round(def.hp * tough), maxHp: Math.round(def.hp * tough),
      face: rand(0, 6.28), step: 0, moving: 0, windup: 0, strike: 0, cool: 1, stun: 0, flash: 0, dead: 0, age: 0, alt: def.fly ? 2.8 : 0,
      phase: rand(0, 6), aggro: false, shotCool: rand(2, 4), stuck: 0 };
    enemies.push(e);
    return e;
  }

  function pickKind() {
    const q = s.active ? QUESTS[s.quest] : null;
    if (q) {
      const wanted = Object.keys(q.need).filter((k) => k !== "dragon" && (s.progress[k] || 0) + enemies.filter((e) => e.kind === k && !e.dead).length < q.need[k]);
      if (wanted.length && Math.random() < 0.75) return wanted[irand(0, wanted.length - 1)];
    }
    const pool = ["imp", "imp", "imp"];
    if (s.quest >= 1 || s.nights >= 2) pool.push("wolf", "wolf");
    if (s.quest >= 2 || s.nights >= 3) pool.push("wraith", "wraith", "griffin");
    if ((s.quest >= 2 || s.nights >= 4) && !enemies.some((e) => e.kind === "troll" && !e.dead)) pool.push("troll");
    return pool[irand(0, pool.length - 1)];
  }

  function startNight() {
    s.nights++;
    spawnTimer = 2;
    chests = [];
    const spots = [[62, -20], [70, 30], [58, 58], [-70, 40], [-20, 90], [30, -88], [78, -58], [-90, -20], [20, 95], [-75, 75], [90, 8]];
    spots.sort(() => Math.random() - 0.5);
    for (const [x, z] of spots) {
      if (chests.length >= 4) break;
      const p = freeSpot(x, z, 1) ? { x, z } : findSpot(1, 8, { x, z });
      if (p) chests.push({ x: p.x, z: p.z, y: world.height(p.x, p.z), face: rand(0, 6.28), open: false });
    }
  }

  function onPhase(id) {
    audio.mood(id);
    if (id === "twilight") { announce("TWILIGHT", "The shops are closing. Steel yourself."); audio.sfx("bell"); }
    if (id === "night") { startNight(); announce(`NIGHT ${s.nights}`, "Mythical things walk. Treasure glints in the wild."); audio.sfx("roar"); }
    if (id === "dawn") {
      announce("DAWN", "The creatures dissolve with the dark.");
      for (const e of enemies) if (!e.dead) e.dead = 0.01;
      shots = []; chests = [];
      audio.sfx("bell");
    }
    if (id === "day") announce("DAY", "The market is open.");
    save();
  }

  function updateEnemy(e, dt) {
    e.age += dt;
    e.flash = Math.max(0, e.flash - dt);
    e.strike = Math.max(0, e.strike - dt);
    if (e.dead) { e.dead += dt; return; }
    if (e.age < 0.8) return;
    const def = e.def, flies = e.kind === "wraith" || def.fly;
    const d = dist(e, player), toP = Math.atan2(player.x - e.x, player.z - e.z);
    const range = def.reach + def.r * 0.6;
    e.moving = 0;
    if (def.fly) e.alt += ((d < 6 || e.stun > 0 ? 0.1 : 2.8) - e.alt) * Math.min(1, dt * 2.2);
    if (e.stun > 0) { e.stun -= dt; e.windup = 0; return; }
    if (d < (def.boss ? 30 : 24)) e.aggro = true;
    else if (d > 55) e.aggro = false;
    e.cool -= dt;
    e.shotCool -= dt;

    if (e.windup > 0) {
      e.windup -= dt;
      e.face = turnToward(e.face, toP, dt * 3);
      if (e.windup <= 0) {
        e.windup = 0;
        e.strike = 0.25;
        e.cool = def.cool * rand(0.8, 1.2);
        if (e.ranged) {
          const n = def.boss ? 3 : 1, mouth = def.boss ? 4 : 0.5;
          for (let i = 0; i < n; i++) {
            const a = toP + (i - (n - 1) / 2) * 0.22, sp = def.boss ? 13 : 8, y = e.y + (def.boss ? 3 : 1.4);
            const x = e.x + Math.sin(a) * mouth, z = e.z + Math.cos(a) * mouth;
            const flight = Math.max(0.2, Math.hypot(player.x - x, player.z - z) / sp);
            shots.push({ x, z, y, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: (player.y + 1 - y) / flight, life: 2.6, dmg: def.boss ? 24 : def.dmg, fire: def.boss });
          }
          e.shotCool = def.boss ? 4.5 : 4;
          audio.sfx(def.boss ? "roar" : "swing");
        } else if (d < range + 0.6 && Math.abs(angleDiff(toP, e.face)) < 1.2 && Math.abs(e.y - player.y) < 2.5) {
          hurtPlayer(def.dmg * (1 + Math.max(0, s.nights - 1) * 0.04), e, e);
        }
      }
      return;
    }

    if (e.aggro && e.cool <= 0 && d < range && !(def.fly && e.alt > 1)) {
      e.ranged = false;
      e.windup = def.windup;
      return;
    }
    if (e.aggro && e.shotCool <= 0 && (e.kind === "wraith" || def.boss) && d > 6 && d < 18) {
      e.ranged = true;
      e.windup = def.windup;
      return;
    }

    let tx = e.aggro ? player.x : -20, tz = e.aggro ? player.z : 10;
    if (!flies) {
      const side = e.x - world.riverX(e.z), other = tx - world.riverX(tz);
      if (side * other < 0 || (world.bridgeAt(e.x, e.z) && Math.abs(side) < 9)) {
        const br = world.bridgeAt(e.x, e.z)?.b || [...world.BRIDGES].sort((a, b) => Math.abs(a.z - e.z) + Math.abs(a.z - tz) - Math.abs(b.z - e.z) - Math.abs(b.z - tz))[0];
        const cx = world.riverX(br.z), dir = Math.sign(other) || 1;
        const lined = Math.abs(e.z - br.z) < br.halfW - 0.6;
        tx = lined ? cx + dir * 14 : cx - dir * 10;
        tz = br.z;
      }
    }
    if (e.aggro && d <= range * 0.8) { e.face = turnToward(e.face, toP, dt * 8); return; }
    let a = Math.atan2(tx - e.x, tz - e.z);
    if (e.stuck > 0.3) a += e.phase > 3 ? 1.4 : -1.4;
    e.face = turnToward(e.face, a, dt * (def.boss ? 2.5 : 6));
    const sp = def.speed * (e.aggro ? 1 : 0.4) * dt;
    const ox = e.x, oz = e.z;
    moveBody(e, Math.sin(a) * sp, Math.cos(a) * sp, def.r, flies);
    e.stuck = Math.hypot(e.x - ox, e.z - oz) < sp * 0.4 ? e.stuck + dt : Math.max(0, e.stuck - dt * 0.7);
    if (e.stuck > 1.6) e.stuck = 0;
    e.moving = 1;
    e.step += sp * (e.kind === "troll" || def.boss ? 2 : 4);
  }

  // ---------- update ----------
  function moveInput() {
    let f = 0, r = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) f++;
    if (keys.has("KeyS") || keys.has("ArrowDown")) f--;
    if (keys.has("KeyD")) r++;
    if (keys.has("KeyA")) r--;
    if (touch.move) {
      r += clamp((touch.move.x - touch.move.x0) / 22, -1, 1);
      f -= clamp((touch.move.y - touch.move.y0) / 22, -1, 1);
    }
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    let x = sy * f - cy * r, z = cy * f + sy * r;
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    return [x, z];
  }

  function updateNpcs(dt) {
    for (const n of npcs) {
      n.moving = 0;
      const near = dist(n, player) < 4 && mode === "play";
      if (near) { n.face = turnToward(n.face, Math.atan2(player.x - n.x, player.z - n.z), dt * 5); continue; }
      if (!n.wander) { n.face = turnToward(n.face, n.baseFace, dt * 3); continue; }
      n.rest -= dt;
      if (!n.goal && n.rest <= 0) n.goal = { x: n.homeX + rand(-n.wander, n.wander), z: n.homeZ + rand(-n.wander, n.wander) };
      if (!n.goal) continue;
      const d = dist(n, n.goal), a = Math.atan2(n.goal.x - n.x, n.goal.z - n.z);
      const ox = n.x, oz = n.z;
      moveBody(n, Math.sin(a) * dt * 1.6, Math.cos(a) * dt * 1.6, 0.4);
      n.face = turnToward(n.face, a, dt * 6);
      n.moving = 1;
      if (d < 0.3 || Math.hypot(n.x - ox, n.z - oz) < dt * 0.4) { n.goal = null; n.rest = rand(1.5, 5); }
    }
  }

  function update(dt) {
    s.time += dt;
    const phase = phaseAt(s.time);
    if (phase.id !== lastPhase) { lastPhase = phase.id; onPhase(phase.id); }

    player.flash = Math.max(0, player.flash - dt);
    player.rollCool = Math.max(0, player.rollCool - dt);
    player.comboTimer = Math.max(0, player.comboTimer - dt);
    const wantBlock = (keys.has("KeyK") || keys.has("MouseBlock") || touch.block !== null) && player.roll <= 0 && player.attack <= 0;
    if (wantBlock && !player.blocking) {
      player.blockTime = 0;
      const near = enemies.filter((e) => !e.dead && dist(e, player) < 8).sort((a, b) => (b.windup > 0) - (a.windup > 0) || dist(a, player) - dist(b, player))[0];
      player.face = near ? Math.atan2(near.x - player.x, near.z - player.z) : cam.yaw;
    }
    player.blocking = wantBlock;
    if (wantBlock) player.blockTime += dt;

    const [mx, mz] = moveInput();
    const moving = Math.hypot(mx, mz);
    if (player.roll > 0) {
      player.roll -= dt;
      moveBody(player, Math.sin(player.rollDir) * 12 * dt, Math.cos(player.rollDir) * 12 * dt, 0.42);
    } else {
      const speed = 6.4 * (player.blocking ? 0.35 : player.attack > 0 ? 0.3 : 1) * (s.armor >= 3 ? 0.95 : 1);
      if (moving > 0.05) {
        moveBody(player, mx * speed * dt, mz * speed * dt, 0.42);
        if (!player.blocking && player.attack <= 0) player.face = turnToward(player.face, Math.atan2(mx, mz), dt * 14);
        player.step += speed * dt * 1.9;
      }
      player.y = world.height(player.x, player.z);
    }
    player.moving += ((moving > 0.05 ? 1 : 0) - player.moving) * Math.min(1, dt * 12);

    if (player.attack > 0) {
      player.attack -= dt;
      if (!player.struck && player.attack < player.attackTime * 0.55) { player.struck = true; resolveSwing(); }
      if (player.attack <= 0) {
        player.comboTimer = 0.45;
        if (player.queued) { player.queued = false; attack(); }
      }
    }

    // camera follows gently when not steering it
    cam.manual = Math.max(0, cam.manual - dt);
    if (keys.has("ArrowLeft")) { cam.yaw += dt * 2.2; cam.manual = 0.5; }
    if (keys.has("ArrowRight")) { cam.yaw -= dt * 2.2; cam.manual = 0.5; }
    if (cam.manual <= 0 && moving > 0.2 && !player.blocking && player.attack <= 0) {
      const diff = angleDiff(Math.atan2(mx, mz), cam.yaw);
      // capped so that strafing circles smoothly instead of whipping round
      if (Math.abs(diff) < 2.3) cam.yaw += clamp(diff * 3, -2.4, 2.4) * dt;
    }

    if (phase.id === "night" && !endCard) {
      spawnTimer -= dt;
      const alive = enemies.filter((e) => !e.dead);
      if (spawnTimer <= 0 && alive.length < Math.min(11, 5 + s.nights)) {
        const near = alive.filter((e) => dist(e, player) < 34).length;
        const spot = near < 2 ? findSpot(17, 30, player, 1.2) : findSpot(28, 70, player, 1.2);
        if (spot) spawn(pickKind(), spot);
        spawnTimer = near < 2 ? 1.6 : 4;
      }
      if (s.active && QUESTS[s.quest]?.need.dragon && !(s.progress.dragon >= 1) && !enemies.some((e) => e.kind === "dragon")) {
        spawn("dragon", { x: 78, z: -58 });
        toast("A roar rolls down from the standing stones...", "#ff8aab");
        audio.sfx("roar");
      }
    }

    for (const e of enemies) updateEnemy(e, dt);
    // keep creatures from stacking
    for (let i = 0; i < enemies.length; i++)
      for (let j = i + 1; j < enemies.length; j++) {
        const a = enemies[i], b = enemies[j], d = dist(a, b), min = a.def.r + b.def.r;
        if (d < min && d > 0.01 && !a.dead && !b.dead) {
          const k = ((min - d) / d) * 0.25, dx = (a.x - b.x) * k, dz = (a.z - b.z) * k;
          moveBody(a, dx, dz, 0.3, a.def.fly);
          moveBody(b, -dx, -dz, 0.3, b.def.fly);
        }
      }
    for (const e of enemies) {
      if (e.dead) continue;
      const d = dist(e, player), min = e.def.r + 0.4;
      if (d < min && d > 0.01 && !(e.def.fly && e.alt > 1.2) && player.roll <= 0)
        moveBody(player, ((player.x - e.x) / d) * (min - d), ((player.z - e.z) / d) * (min - d), 0.42);
    }
    enemies = enemies.filter((e) => e.dead < 0.6);

    for (const p of shots) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (Math.hypot(p.x - player.x, p.z - player.z) < (p.fire ? 1.2 : 0.8) && Math.abs(p.y - player.y - 1) < 1.5) {
        hurtPlayer(p.dmg, { x: p.x - p.vx, z: p.z - p.vz });
        p.life = 0;
      }
      if (p.y < world.height(p.x, p.z)) p.life = 0;
    }
    shots = shots.filter((p) => p.life > 0);

    for (const l of loot) {
      l.age += dt;
      const d = dist(l, player);
      if (l.age > 0.45 && d < 3.5) {
        l.x += (player.x - l.x) * Math.min(1, dt * 9);
        l.z += (player.z - l.z) * Math.min(1, dt * 9);
        if (d < 0.8) {
          l.taken = true;
          s.gold += l.value;
          if (l.kind === "gem") { s.score += 50; toast(`Gemstone! +${l.value} gold`, "#ffe39a"); }
          audio.sfx("coin");
        }
      } else if (l.age < 0.6) {
        l.x += l.vx * dt;
        l.z += l.vz * dt;
      }
      l.y = world.height(l.x, l.z);
    }
    loot = loot.filter((l) => !l.taken && l.age < 40);
    updateNpcs(dt);
  }

  // ---------- camera & scene ----------
  function chaseCamera() {
    const target = [player.x, player.y + 2, player.z];
    const fx = Math.sin(cam.yaw) * Math.cos(cam.pitch), fz = Math.cos(cam.yaw) * Math.cos(cam.pitch), fy = Math.sin(cam.pitch);
    let d = 1.2;
    for (let t = 1.4; t <= cam.dist; t += 0.35) {
      const x = target[0] - fx * t, z = target[2] - fz * t, y = target[1] + fy * t;
      const blocked = y < world.height(x, z) + 0.45 || world.colliders.some((c) => c.r === undefined
        ? y < c.h && x > c.x0 - 0.7 && x < c.x1 + 0.7 && z > c.z0 - 0.7 && z < c.z1 + 0.7
        : c.r > 1.5 && y < c.h && Math.hypot(x - c.x, z - c.z) < c.r + 0.3);
      if (blocked) break;
      d = t;
    }
    const jig = shake > 0 ? () => rand(-shake, shake) * 0.4 : () => 0;
    const eye = [target[0] - fx * d + jig(), target[1] + fy * d + jig(), target[2] - fz * d];
    // aim nearer the hero when a wall pulls the camera in, so they stay in frame
    const ahead = 3 * (d / cam.dist) ** 2;
    const lead = [target[0] + fx * ahead, target[1] + 0.2 - (1 - d / cam.dist) * 1.6, target[2] + fz * ahead];
    return { eye, target: lead, focus: [player.x, player.y, player.z] };
  }

  const SHOTS = [
    { env: "day", from: [0.5, 3.6, 41], to: [-0.5, 3.2, 27], look: [0, 5.6, -8], look2: [0, 5.2, -12] },
    { env: "twilight", from: [-22, 13, -30], to: [-36, 12, -38], look: [-52, 11, -82], look2: [-52, 11, -82] },
    { env: "day", from: [-12, 7, 25], to: [-9, 5, 14], look: [-27, 1, 4], look2: [-27, 1, 4] },
    { env: "night", from: [57, 7, -40], to: [61, 5, -49], look: [78, 3.5, -58], look2: [78, 3.5, -58] },
    { env: "night", from: [0.5, 4.6, 33], to: [3, 3.8, 25], look: [2, 2.6, 9], look2: [3, 2.4, 9] },
  ];
  const SHOT_LEN = 8;
  let attractShot = -1;

  function attractScene(dt) {
    attractClock += dt;
    const i = Math.floor(attractClock / SHOT_LEN) % SHOTS.length, k = (attractClock % SHOT_LEN) / SHOT_LEN;
    const sh = SHOTS[i];
    const at = (a, b) => a.map((v, j) => v + (b[j] - v) * k);
    if (i !== attractShot) {
      attractShot = i;
      enemies = [];
      resetNpcs();
      if (i === 3) { spawn("dragon", { x: 78, z: -58 }).face = -0.9; }
      if (i === 4) {
        spawn("imp", { x: 13, z: 10 }); spawn("wolf", { x: 17, z: 11.5 }); spawn("wraith", { x: 9, z: 8 });
      }
    }
    updateNpcs(dt);
    for (const e of enemies) {
      e.age += dt;
      if (i === 4) {
        e.face = -Math.PI / 2;
        moveBody(e, -dt * 1.6, 0, 0.5, true);
        e.moving = 1;
        e.step += dt * 8;
      }
    }
    return { eye: at(sh.from, sh.to), target: at(sh.look, sh.look2), focus: at(sh.look, sh.look2), env: ENV[sh.env], fade: Math.min(1, Math.min(k, 1 - k) * 10) };
  }

  function scene(dt) {
    let view3d, env;
    if (mode === "attract") {
      view3d = attractScene(dt);
      env = view3d.env;
    } else {
      view3d = chaseCamera();
      env = environment(s.time);
    }
    const draws = [{ mesh: town.mesh, model: identity }];
    if (mode !== "attract") actors.hero(draws, player, s, clock);
    else if (attractShot === 0 || attractShot === 4) {
      const hx = attractShot === 4 ? -3.5 : 0;
      actors.hero(draws, { x: hx, y: world.height(hx, 10), z: 10, face: attractShot === 4 ? Math.PI / 2 : 0, step: 0, moving: 0, attack: 0, roll: 0, flash: 0 },
        { sword: 3, armor: 3, shield: 2 }, clock);
    }
    const eye = view3d.eye;
    const close = (o) => Math.hypot(o.x - eye[0], o.z - eye[2]) < 95;
    for (const n of npcs) if (visible(n) && close(n) && !(mode === "attract" && attractShot === 4)) actors.person(draws, n, clock);
    for (const e of enemies) actors.creature(draws, e, clock);
    for (const c of chests) actors.chest(draws, c, clock);
    for (const l of loot) actors.loot(draws, l, clock);
    for (const p of shots) {
      const g = actors.rig(draws, p.x, p.y, p.z, clock * 7);
      const r = p.fire ? 0.8 : 0.4;
      g.ball(0, 0, 0, r, r, r, 1, p.fire ? 13 : 11, true);
    }

    const focus = view3d.focus;
    const lights = world.lamps
      .map((l) => [l[0], l[1], l[2], 7.5])
      .filter(() => env.night > 0.25)
      .sort((a, b) => Math.hypot(a[0] - focus[0], a[2] - focus[2]) - Math.hypot(b[0] - focus[0], b[2] - focus[2]))
      .slice(0, 7);
    // a negative radius marks the hero's own pale moon-glow
    if (env.night > 0.5 && mode === "play") lights.unshift([player.x, player.y + 2.6, player.z, -6]);
    for (const p of shots.slice(0, 2)) lights.unshift([p.x, p.y, p.z, 6]);
    if (mode === "attract" && attractShot === 3) lights.unshift([70, 4, -53, 16]);
    for (const e of enemies) if (e.def.boss && e.windup > 0) lights.unshift([e.x + Math.sin(e.face) * 4, e.y + 3, e.z + Math.cos(e.face) * 4, 12]);

    vp = renderer.render({ eye, target: view3d.target, focus, env, draws, lights, time: clock, hurt: mode === "play" ? Math.max(hurtFx, s.hp < maxHp() * 0.25 ? 0.25 : 0) : 0 });
    return view3d;
  }

  // ---------- HUD ----------
  let pixel = 3, W = 320, H = 180, safe = { t: 0, r: 0, b: 0, l: 0 };
  function resize() {
    pixel = Math.max(1, Math.min(Math.round(innerHeight / 340), Math.floor(innerWidth / 330)));
    W = Math.ceil(innerWidth / pixel);
    H = Math.ceil(innerHeight / pixel);
    // the 3D scene uses finer, whole device pixels than the chunky HUD
    const dpr = window.devicePixelRatio || 1;
    const fine = Math.min(pixel, Math.max(1, Math.round((innerHeight * dpr) / 640)) / dpr);
    const sw = Math.ceil(innerWidth / fine), sh = Math.ceil(innerHeight / fine);
    renderer.resize(sw, sh);
    view.style.width = sw * fine + "px";
    view.style.height = sh * fine + "px";
    hudCanvas.width = W;
    hudCanvas.height = H;
    hud.imageSmoothingEnabled = false;
    hudCanvas.style.width = W * pixel + "px";
    hudCanvas.style.height = H * pixel + "px";
    const cs = getComputedStyle(probe);
    safe = { t: parseFloat(cs.paddingTop) / pixel, r: parseFloat(cs.paddingRight) / pixel, b: parseFloat(cs.paddingBottom) / pixel, l: parseFloat(cs.paddingLeft) / pixel };
  }
  addEventListener("resize", resize);

  const INK = "#14123a", PAPER = "#f4d3e3", DIM = "#c48fbe", GOLD = "#ffe39a", ROSE = "#ff6f96";
  const rect = (x, y, w, h, c) => { hud.fillStyle = c; hud.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const text = (t, x, y, c = PAPER, o = {}) => font.draw(hud, t, x, y, c, { shadow: INK, ...o });
  function panel(x, y, w, h) {
    rect(x + 1, y, w - 2, h, INK);
    rect(x, y + 1, w, h - 2, INK);
    rect(x + 2, y + 2, w - 4, h - 4, DIM);
    rect(x + 3, y + 3, w - 6, h - 6, "#241f55");
  }
  const ink = (t, x, y, c, o) => font.draw(hud, t, x, y, c, o);
  function button(x, y, w, h, label, act, selected) {
    rect(x, y, w, h, selected ? GOLD : DIM);
    rect(x + 1, y + 1, w - 2, h - 2, selected ? "#5a3a7a" : "#2c2760");
    text(label, x + w / 2, y + Math.floor((h - 7) / 2), selected ? GOLD : PAPER, { align: 0.5 });
    hits.push({ x, y, w, h, act });
  }
  function bar(x, y, w, h, k, color) {
    rect(x, y, w, h, INK);
    rect(x + 1, y + 1, w - 2, h - 2, "#3a2d66");
    rect(x + 1, y + 1, Math.ceil((w - 2) * clamp(k, 0, 1)), h - 2, color);
  }
  function project(x, y, z) {
    const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (w <= 0.3) return null;
    const px = (vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w, py = (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w;
    if (Math.abs(px) > 1.1 || Math.abs(py) > 1.1) return null;
    return [(px * 0.5 + 0.5) * W, (0.5 - py * 0.5) * H, w];
  }

  // map: pre-drawn once, 1 pixel per world unit
  const mapBase = document.createElement("canvas");
  mapBase.width = mapBase.height = 240;
  (function drawMapBase() {
    const c = mapBase.getContext("2d");
    const put = (x, z, w, h, color) => { c.fillStyle = color; c.fillRect(Math.round(x + 120), Math.round(z + 120), Math.ceil(w), Math.ceil(h)); };
    put(-120, -120, 240, 240, "#5a4386");
    for (let z = -120; z < 120; z++) put(world.riverX(z) - 5.5, z, 11, 1, "#b77bb0");
    put(world.CASTLE.x - 19, world.CASTLE.z - 19, 38, 38, "#8a68a4");
    for (const br of world.BRIDGES) put(world.riverX(br.z) - 9, br.z - br.halfW, 18, br.halfW * 2, "#e8bcd6");
    put(-52, 9, 98, 2, "#9e78ac");
    put(-13, -34, 2, 80, "#9e78ac");
    put(12, -34, 2, 80, "#9e78ac");
    for (const b of world.colliders) if (b.r === undefined) put(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0, "#1b1844");
    for (const b of world.colliders) if (b.r > 0.8) put(b.x - b.r / 1.4, b.z - b.r / 1.4, b.r * 1.4, b.r * 1.4, "#2c2660");
  })();

  function markers(put) {
    for (const n of npcs) if (visible(n)) put(n.x, n.z, n.id === "captain" ? GOLD : "#ffffff", 2);
    for (const c of chests) if (!c.open) put(c.x, c.z, GOLD, 3);
    for (const e of enemies) if (!e.dead) put(e.x, e.z, ROSE, e.def.boss ? 5 : 3);
  }

  function minimap(x, y, size) {
    panel(x - 3, y - 3, size + 6, size + 6);
    hud.save();
    hud.beginPath();
    hud.rect(x, y, size, size);
    hud.clip();
    rect(x, y, size, size, "#3a2d66");
    hud.drawImage(mapBase, Math.round(x + size / 2 - player.x - 120), Math.round(y + size / 2 - player.z - 120));
    markers((mx, mz, color, d) => {
      const px = clamp(x + size / 2 + mx - player.x, x + 2, x + size - 2), py = clamp(y + size / 2 + mz - player.z, y + 2, y + size - 2);
      rect(px - d / 2, py - d / 2, d, d, color);
    });
    const cx = x + size / 2, cy = y + size / 2;
    rect(cx - 2, cy - 2, 4, 4, INK);
    rect(cx - 1, cy - 1, 2, 2, "#fff");
    rect(cx + Math.sin(cam.yaw) * 4 - 1, cy + Math.cos(cam.yaw) * 4 - 1, 2, 2, GOLD);
    hud.restore();
    text("N", x + size / 2, y + 1, PAPER, { align: 0.5 });
  }

  function fullMap() {
    rect(0, 0, W, H, "rgba(12,12,40,.75)");
    const size = Math.min(W - 16, H - 40, 240), x = Math.floor((W - size) / 2), y = Math.floor((H - size) / 2) + 6;
    const k = size / 240;
    panel(x - 4, y - 4, size + 8, size + 8);
    hud.drawImage(mapBase, x, y, size, size);
    markers((mx, mz, color, d) => rect(x + (mx + 120) * k - d / 2, y + (mz + 120) * k - d / 2, d, d, color));
    rect(x + (player.x + 120) * k - 3, y + (player.z + 120) * k - 3, 6, 6, INK);
    rect(x + (player.x + 120) * k - 2, y + (player.z + 120) * k - 2, 4, 4, "#fff");
    const label = (t, wx, wz) => text(t, x + (wx + 120) * k, y + (wz + 120) * k - 4, PAPER, { align: 0.5 });
    label("Castle", -52, -82);
    label("Market", -38, -3);
    label("Inn", -40, 17);
    label("Chapel", 36, 30);
    label("Stones", 78, -58);
    label("Graves", -47, 78);
    label("Mill", 50, 76);
    label("Old Tower", 76, 46);
    text("MAP OF DUSKMERE  -  M to close", W / 2, y - 16, GOLD, { align: 0.5 });
  }

  function drawWorldLabels() {
    for (const n of npcs) {
      if (!visible(n)) continue;
      const d = dist(n, player), mark = n.id === "captain" && QUESTS[s.quest] && (!s.active || questComplete());
      if (d > (mark ? 45 : 11)) continue;
      const p = project(n.x, n.y + (n.small ? 1.9 : 2.7), n.z);
      if (!p) continue;
      if (d <= 11) text(n.name, p[0], p[1] - 8, PAPER, { align: 0.5 });
      if (mark) text("!", p[0], p[1] - 22 + Math.round(Math.sin(clock * 4) * 2), GOLD, { s: 2, align: 0.5 });
    }
    for (const e of enemies) {
      if (e.dead || e.def.boss) continue;
      const p = project(e.x, e.y + e.def.r * 2 + 0.9 + e.alt, e.z);
      if (!p || p[2] > 34) continue;
      if (e.hp < e.maxHp) bar(p[0] - 12, p[1], 24, 4, e.hp / e.maxHp, ROSE);
      if (e.windup > 0) text("!", p[0], p[1] - 17, "#ff4f7b", { s: 2, align: 0.5 });
      else if (e.stun > 0) text("*", p[0] + Math.sin(clock * 9) * 5, p[1] - 10, GOLD, { align: 0.5 });
      else if (e.aggro && p[2] < 14) text(e.def.name, p[0], p[1] - 10, DIM, { align: 0.5 });
    }
    for (const c of chests) {
      if (c.open || dist(c, player) > 26) continue;
      const p = project(c.x, c.y + 2.1, c.z);
      if (p) text("*", p[0], p[1], GOLD, { align: 0.5 });
    }
    for (const f of floaters) {
      const p = project(f.x, f.y + (1 - f.life) * 0.9, f.z);
      if (p) text(f.text, p[0], p[1], f.color, { align: 0.5 });
    }
  }

  function phaseDial(cx, y) {
    const p = phaseAt(s.time);
    const w = 118;
    panel(cx - w / 2, y, w, 26);
    const night = p.id === "night", ix = cx - w / 2 + 14, iy = y + 13;
    for (let dy = -5; dy <= 5; dy++) {
      const half = Math.floor(Math.sqrt(30 - dy * dy));
      rect(ix - half, iy + dy, half * 2, 1, night ? "#c9c3ee" : p.id === "day" ? GOLD : "#ff9c8a");
    }
    if (night) for (let dy = -4; dy <= 3; dy++) rect(ix, iy + dy, Math.floor(Math.sqrt(18 - dy * dy)) + 1, 1, "#241f55");
    if (p.id === "twilight" || p.id === "dawn") rect(ix - 6, iy + 1, 13, 6, "#241f55");
    text(night ? `NIGHT ${s.nights}` : p.label, cx + 9, y + 6, PAPER, { align: 0.5 });
    bar(cx - 34, y + 17, 86, 4, p.at / p.len, night ? "#8582bd" : DIM);
  }

  function drawPlayHud(dt) {
    const l = Math.ceil(safe.l) + 6, r = W - Math.ceil(safe.r) - 6, t = Math.ceil(safe.t) + 6, b = H - Math.ceil(safe.b) - 6;
    const narrow = W < 450;
    drawWorldLabels();

    panel(l, t, 124, 48);
    text("LIFE", l + 6, t + 6, DIM);
    bar(l + 34, t + 6, 84, 8, s.hp / maxHp(), s.hp < maxHp() * 0.3 ? "#ff4f7b" : "#e78ab6");
    text(`${Math.ceil(Math.max(0, s.hp))}/${maxHp()}`, l + 76, t + 6, "#fff", { align: 0.5 });
    text(`Gold ${s.gold}`, l + 6, t + 17, GOLD);
    text(`Renown ${s.score}`, l + 6, t + 27, PAPER);
    text(`Draughts ${s.potions}`, l + 6, t + 37, PAPER);

    const mapSize = narrow ? 46 : 66;
    minimap(r - mapSize - 3, t + 3, mapSize);
    phaseDial(narrow ? l + 59 : W / 2, narrow ? t + 52 : t);

    let qy = t + (narrow ? 82 : 52);
    const q = QUESTS[s.quest];
    if (q && s.active) {
      text(q.title, l + 2, qy, GOLD);
      for (const [k, v] of Object.entries(q.need)) text(`${CREATURES[k].name} ${Math.min(v, s.progress[k] || 0)}/${v}`, l + 2, (qy += 10), PAPER);
      if (questComplete()) text("Report to the captain", l + 2, (qy += 10), GOLD);
    } else if (q) {
      text("Seek Captain Roswen", l + 2, qy, GOLD);
      text("at the castle gate", l + 2, (qy += 10), DIM);
    }

    const boss = enemies.find((e) => e.def.boss && !e.dead && e.aggro);
    if (boss) {
      const w = Math.min(220, W - 40), y = t + (narrow ? 112 : 40);
      text(boss.def.name, W / 2, y, "#ff8aab", { align: 0.5 });
      bar(W / 2 - w / 2, y + 11, w, 7, boss.hp / boss.maxHp, "#ff4f7b");
    }

    if (!touch.active && !narrow && !dialog && !shop) text(`${SWORDS[s.sword].name} / ${ARMORS[s.armor].name} / ${SHIELDS[s.shield].name}`, r, b - 8, DIM, { align: 1 });

    const it = !dialog && !shop && nearestInteract();
    if (it) {
      const label = touch.active ? it.label.slice(3) : it.label, w = font.width(label) + 16, y = b - (touch.active ? 76 : 34);
      button(W / 2 - w / 2, y, w, 15, label, interact);
    }

    let ty = b - (touch.active ? 90 : 48);
    for (let i = toasts.length - 1; i >= 0; i--) {
      text(toasts[i].text, W / 2, ty, toasts[i].color, { align: 0.5 });
      ty -= 11;
    }

    if (banner && !dialog && !shop) {
      const scale = font.width(banner.title, 3) < W - 20 ? 3 : 2;
      const y = Math.floor(H * 0.23);
      hud.globalAlpha = clamp(banner.life, 0, 1);
      text(banner.title, W / 2, y, PAPER, { s: scale, align: 0.5 });
      font.wrap(banner.sub, W - 30).forEach((line, i) => text(line, W / 2, y + scale * 10 + i * 11, DIM, { align: 0.5 }));
      hud.globalAlpha = 1;
    }

    if (touch.active && !busy()) {
      const R = 17;
      const pad = (x, y, label, act, hold) => {
        rect(x - R, y - R + 4, R * 2, R * 2 - 8, "rgba(36,31,85,.8)");
        rect(x - R + 4, y - R, R * 2 - 8, R * 2, "rgba(36,31,85,.8)");
        text(label, x, y - 3, PAPER, { align: 0.5 });
        hits.push({ x: x - R, y: y - R, w: R * 2, h: R * 2, act, hold });
      };
      pad(r - 20, b - 22, "HIT", attack);
      pad(r - 60, b - 20, "BLK", () => {}, true);
      pad(r - 20, b - 62, "ROLL", dodge);
      pad(r - 60, b - 60, `POT${s.potions}`, drink);
      button(r - 92, t, 20, 14, "M", () => { showMap = true; });
      button(r - 92, t + 18, 20, 14, "II", () => { paused = true; });
      if (touch.move) {
        rect(touch.move.x0 - 2, touch.move.y0 - 2, 4, 4, DIM);
        rect(touch.move.x - 6, touch.move.y - 6, 12, 12, "rgba(244,211,227,.6)");
      }
    }
  }

  function drawDialog(dt) {
    const d = dialog, line = d.lines[d.i];
    if (d.chars < line.length) {
      const before = Math.floor(d.chars);
      d.chars = Math.min(line.length, d.chars + dt * 55);
      if (Math.floor(d.chars / 3) !== Math.floor(before / 3)) audio.sfx("talk");
    }
    const w = Math.min(330, W - 12), x = Math.floor((W - w) / 2);
    const lines = font.wrap(line, w - 20);
    const last = d.i === d.lines.length - 1;
    const choices = last && d.choices && d.chars >= line.length ? d.choices : null;
    const h = 36 + lines.length * 11 + (last && d.choices ? d.choices.length * 17 : 4);
    const y = H - Math.ceil(safe.b) - h - 8;
    panel(x, y, w, h);
    text(d.name, x + 10, y + 8, GOLD);
    if (w > 270) text(d.role, x + w - 10, y + 8, DIM, { align: 1 });
    let shown = Math.floor(d.chars);
    lines.forEach((t, i) => {
      text(t.slice(0, Math.max(0, shown)), x + 10, y + 21 + i * 11);
      shown -= t.length + 1;
    });
    const cy = y + 25 + lines.length * 11;
    if (choices) choices.forEach((c, i) => button(x + 10, cy + i * 17, w - 20, 15, `${i + 1}. ${c.label}`, () => choose(i), d.sel === i));
    else if (!(last && d.choices)) text(touch.active ? "Tap" : "E", x + w - 10, y + h - 13, DIM, { align: 1 });
  }

  function drawShop() {
    const items = shopItems();
    const w = Math.min(320, W - 8), x = Math.floor((W - w) / 2);
    const twoLine = w < 300;
    const rowH = twoLine ? 21 : clamp(Math.floor((H - 70) / (items.length + 1)), 13, 17);
    const h = 44 + (items.length + 1) * rowH;
    const y = Math.max(2, Math.floor((H - h) / 2));
    rect(0, 0, W, H, "rgba(12,12,40,.55)");
    panel(x, y, w, h);
    text(`${shop.who.name}'s ${shop.who.role === "Armorer" ? "Armory" : shop.who.role === "Blacksmith" ? "Forge" : "Stall"}`, x + 10, y + 8, GOLD);
    text(`Gold ${s.gold}`, x + w - 10, y + 8, GOLD, { align: 1 });
    text(shop.note, x + 10, y + 19, DIM);
    items.forEach((it, i) => {
      const ry = y + 31 + i * rowH, sel = shop.sel === i;
      rect(x + 6, ry, w - 12, rowH - 1, sel ? "#5a3a7a" : "#2c2760");
      const color = it.owned ? DIM : s.gold >= it.price ? PAPER : "#9a7aa8";
      const price = it.equipped ? "WORN" : it.owned ? "-" : `${it.price}g`;
      const ty = ry + (twoLine ? 2 : Math.floor((rowH - 8) / 2));
      text(it.name, x + 10, ty, color);
      text(it.info, twoLine ? x + 10 : x + 140, twoLine ? ty + 10 : ty, DIM);
      text(price, x + w - 10, ty, it.equipped ? GOLD : color, { align: 1 });
      hits.push({ x: x + 6, y: ry, w: w - 12, h: rowH - 1, act: () => { shop.sel = i; buy(i); } });
    });
    button(x + 6, y + 31 + items.length * rowH + 2, w - 12, Math.min(15, rowH), "Leave", () => { shop = null; }, shop.sel === items.length);
  }

  function drawPause() {
    rect(0, 0, W, H, "rgba(12,12,40,.72)");
    const cx = W / 2;
    let y = Math.max(8, H / 2 - 82);
    text("PAUSED", cx, y, PAPER, { s: 3, align: 0.5 });
    y += 36;
    const help = touch.active
      ? ["Left side: move.  Right side: look.", "HIT, BLK, ROLL and POT on the right."]
      : ["WASD move    Mouse / arrows look", "Left click or J: sword (3-hit combo)", "Right click or K: shield", "Raise it just in time to parry", "Space: dodge roll   E: talk / open", "Q: draught   M: map   N: sound"];
    for (const h of help) { text(h, cx, y, DIM, { align: 0.5 }); y += 11; }
    y += 8;
    button(cx - 60, y, 120, 16, "Resume", () => { paused = false; }, true);
    button(cx - 60, y + 20, 120, 16, "Save and quit", () => onKey("KeyQ"));
  }

  function drawEndCard() {
    rect(0, 0, W, H, endCard.dead ? "rgba(30,6,30,.8)" : "rgba(20,14,56,.62)");
    const scale = font.width(endCard.title, 3) < W - 16 ? 3 : 2;
    let y = Math.floor(H * 0.3);
    text(endCard.title, W / 2, y, endCard.dead ? ROSE : GOLD, { s: scale, align: 0.5 });
    y += scale * 12;
    for (const line of endCard.lines.flatMap((t) => font.wrap(t, W - 24))) { text(line, W / 2, y, PAPER, { align: 0.5 }); y += 12; }
    text(touch.active ? "Tap to continue" : endCard.hint, W / 2, y + 14, DIM, { align: 0.5 });
  }

  function drawAttract(fade) {
    if (fade < 1) rect(0, 0, W, H, `rgba(14,12,44,${(1 - fade) * 0.9})`);
    const scale = Math.max(3, Math.min(7, Math.floor((W - 24) / 52)));
    const y = Math.max(Math.ceil(safe.t) + 14, Math.floor(H * 0.1));
    const night = SHOTS[attractShot]?.env === "night";
    font.draw(hud, "DUSKMERE", W / 2 + Math.ceil(scale / 2), y + Math.ceil(scale / 2), "#8a5a9c", { s: scale, align: 0.5 });
    font.draw(hud, "DUSKMERE", W / 2, y, night ? PAPER : INK, { s: scale, align: 0.5 });
    let ty = y + scale * 9 + 4;
    const lines = font.wrap("By day the river town trades. By night, something comes to collect.", Math.min(W - 24, 280));
    const tw = Math.max(...lines.map((t) => font.width(t))) + 12;
    rect(W / 2 - tw / 2, ty - 3, tw, lines.length * 11 + 3, "rgba(244,211,227,.82)");
    for (const line of lines) { ink(line, W / 2, ty, INK, { align: 0.5 }); ty += 11; }

    const saved = readSave();
    const b = H - Math.ceil(safe.b) - 10;
    const prompt = saved ? "PRESS ENTER OR TAP TO CONTINUE" : "PRESS ENTER OR TAP TO BEGIN";
    const w = Math.min(W - 16, font.width(prompt) + 24);
    const py = b - (saved ? 48 : 30);
    panel(W / 2 - w / 2, py, w, 19);
    text(prompt, W / 2, py + 6, Math.floor(clock * 1.8) % 2 ? DIM : GOLD, { align: 0.5 });
    hits.push({ x: W / 2 - w / 2, y: py, w, h: 19, act: () => startGame(!!saved) });
    if (saved) button(W / 2 - 55, py + 22, 110, 14, "R  New tale", () => startGame(false));
    text("Slay by night. Trade by day. Wake no wyrm unready.", W / 2, b - 7, PAPER, { align: 0.5 });
  }

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    const frozen = mode === "play" && (paused || showMap || dialog || shop || endCard);
    if (!paused) clock += dt;
    if (mode === "play" && !frozen) {
      update(dt);
      for (const f of floaters) f.life -= dt;
      floaters = floaters.filter((f) => f.life > 0);
      for (const t of toasts) t.life -= dt;
      toasts = toasts.filter((t) => t.life > 0);
      if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }
      hurtFx = Math.max(0, hurtFx - dt);
      shake = Math.max(0, shake - dt);
    }
    const v = scene(dt);
    hud.clearRect(0, 0, W, H);
    hits = [];
    if (mode === "attract") drawAttract(v.fade);
    else {
      drawPlayHud(dt);
      if (showMap) fullMap();
      if (shop) { hits = []; drawShop(); }
      if (dialog) { hits = []; drawDialog(dt); }
      if (paused) { hits = []; drawPause(); }
      if (endCard) { hits = []; drawEndCard(); }
    }
    requestAnimationFrame(frame);
  }

  resetNpcs();
  resize();
  requestAnimationFrame(frame);

  if (new URLSearchParams(location.search).has("debug")) {
    DM.debug = { state: () => s, player, cam, enemies: () => enemies, npcs: () => npcs, chests: () => chests, mode: () => mode,
      setPhase: (id) => { s.time = Math.floor(s.time / CYCLE) * CYCLE + phaseStart(id) + 12; }, spawn, talk, startGame,
      phase: () => phaseAt(s.time).id, ui: () => ({ dialog, shop, endCard, paused, showMap }) };
  }
})();
