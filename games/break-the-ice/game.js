/* ============================================================
   BREAK THE ICE — voxel bird-therapy arcade
   Main game logic. Depends on audio.js (Sound) + voxel.js (Vox).
   ============================================================ */
(function () {
  "use strict";

  // ---------- DOM ----------
  var canvas = document.getElementById("game");
  var hud = document.getElementById("hud");
  var overlay = document.getElementById("overlay");
  var screenAttract = document.getElementById("screenAttract");
  var screenPause = document.getElementById("screenPause");
  var screenOver = document.getElementById("screenOver");
  var bannerEl = document.getElementById("banner");
  var rageFlashEl = document.getElementById("rageFlash");
  var bubbleEl = document.getElementById("bubble");
  var touchEl = document.getElementById("touch");

  var el = {
    score: document.getElementById("scoreVal"),
    high: document.getElementById("highVal"),
    wave: document.getElementById("waveVal"),
    broken: document.getElementById("brokenVal"),
    quota: document.getElementById("quotaVal"),
    timerFill: document.getElementById("timerFill"),
    lives: document.getElementById("livesBox"),
    combo: document.getElementById("comboBox"),
    comboVal: document.getElementById("comboVal"),
    rageWrap: document.getElementById("rageWrap"),
    rageFill: document.getElementById("rageFill"),
    rageHint: document.getElementById("rageHint"),
    finalScore: document.getElementById("finalScore"),
    finalWave: document.getElementById("finalWave"),
    finalCombo: document.getElementById("finalCombo"),
    finalHigh: document.getElementById("finalHigh"),
    newBest: document.getElementById("newBest"),
    overQuip: document.getElementById("overQuip"),
    muteBtn: document.getElementById("muteBtn"),
    pauseBtn: document.getElementById("pauseBtn")
  };

  // ---------- Config ----------
  var COLS = 9, ROWS = 9;
  var H_ICE = 0.5;              // ice block height (world units)
  var SLAM_RADIUS = 1.65;       // world-unit radius of a slam
  var SLAM_COOLDOWN = 0.30;
  var RAGE_RADIUS = 4.6;
  var MOVE_SPEED = 4.6;         // cells / second
  var COMBO_WINDOW = 2.6;       // seconds to keep combo alive
  var RESPAWN_INTERVAL = 0.55;
  var MAX_ICE_RATIO = 0.82;

  var ICE_TYPES = {
    cracked: { hp: 1, points: 10, rage: 3, color: "#a9e4ff", top: "#d8f4ff" },
    normal:  { hp: 1, points: 15, rage: 4, color: "#63c1ef", top: "#9ad9ff" },
    hard:    { hp: 2, points: 30, rage: 7, color: "#3d8ed8", top: "#6db1e9" },
    fish:    { hp: 1, points: 60, rage: 12, color: "#8fd2f2", top: "#cdeeff" }
  };

  var THERAPY_QUOTES = [
    "“IF IT’S YOUR FIRST TIME AT BIRD THERAPY: WELCOME.”",
    "“I’VE GOT A LITTLE EXERCISE TO BREAK THE ICE...”",
    "“So. How has everyone been?”",
    "“Remember: feelings are not ice. Ice is ice.”",
    "“Does anyone want to share?”",
    "“This is a safe space. The ice is not.”",
    "“BREAK. THE. ICE.”",
    "“Let’s sit with that discomfort.”",
    "“Who’s ready to thaw out?”"
  ];

  var OVER_QUIPS = [
    "The owl writes “making progress” in the chart.",
    "The penguin stares at the ice. The ice stares back.",
    "Group therapy is hard. Ice is slippery.",
    "The owl recommends a few more sessions.",
    "Somewhere, a penguin is still thawing out."
  ];

  // ---------- State ----------
  var state = {
    mode: "attract",            // attract | game
    phase: "idle",              // intro | play | clear | over | paused
    time: 0,
    score: 0,
    high: 0,
    wave: 1,
    lives: 3,
    destroyed: 0,
    quota: 20,
    timeLeft: 40,
    timeLimit: 40,
    combo: 0,
    comboTimer: 0,
    bestCombo: 1,
    rage: 0,
    rageReady: false,
    slamCd: 0,
    hitStop: 0,
    phaseTimer: 0,
    respawnTimer: 0,
    shakeT: 0
  };

  var grid = [];                // grid[y][x] = null | ice object
  var player = {
    x: COLS / 2, y: ROWS / 2,
    vx: 0, vy: 0,
    baseZ: 0, targetZ: 0,
    zOff: 0,
    faceX: 0,
    moving: false,
    slamAnim: 0,
    wingFlap: 0,
    bob: Math.random() * 6
  };

  var snow = [];
  var birds = [];               // scattering birds during rage
  var owl = { x: -1.6, y: -1.6, hop: 0, blink: 0 };

  var keys = {};
  var touchInput = { x: 0, y: 0, active: false };
  var isTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints || 0) > 0;

  // ---------- Helpers ----------
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  function loadHigh() {
    try { state.high = parseInt(localStorage.getItem("bti_high") || "0", 10) || 0; }
    catch (e) { state.high = 0; }
  }
  function saveHigh() {
    try { localStorage.setItem("bti_high", String(state.high)); } catch (e) {}
  }
  // ---------- Field / ice ----------
  function pickIceType(n) {
    var r = Math.random();
    var fishChance = 0.06;
    var hardChance = Math.min(0.32, 0.06 + n * 0.035);
    var crackedChance = 0.24;
    if (r < fishChance) return "fish";
    if (r < fishChance + hardChance) return "hard";
    if (r < fishChance + hardChance + crackedChance) return "cracked";
    return "normal";
  }

  function makeIce(x, y, n) {
    var t = pickIceType(n);
    var def = ICE_TYPES[t];
    return {
      x: x, y: y, type: t,
      hp: def.hp, maxHp: def.hp,
      crack: 0,
      wobble: Math.random() * Math.PI * 2,
      spawnT: 0, birth: 0,       // flinch timer + spawn pop-in timer
      dying: 0
    };
  }

  function buildField(n) {
    grid = [];
    for (var y = 0; y < ROWS; y++) {
      var row = [];
      for (var x = 0; x < COLS; x++) row.push(null);
      grid.push(row);
    }
    var cx = Math.floor(COLS / 2), cy = Math.floor(ROWS / 2);
    for (var yy = 0; yy < ROWS; yy++) {
      for (var xx = 0; xx < COLS; xx++) {
        // keep the spawn cell (and a little ring) clear
        if (Math.abs(xx - cx) <= 0 && Math.abs(yy - cy) <= 0) continue;
        grid[yy][xx] = makeIce(xx, yy, n);
      }
    }
  }

  function countIce() {
    var c = 0;
    for (var y = 0; y < ROWS; y++)
      for (var x = 0; x < COLS; x++)
        if (grid[y][x]) c++;
    return c;
  }

  function maxIce() { return Math.floor(COLS * ROWS * MAX_ICE_RATIO); }

  function respawnIce(n) {
    if (countIce() >= maxIce()) return;
    // collect empty cells
    var empties = [];
    for (var y = 0; y < ROWS; y++)
      for (var x = 0; x < COLS; x++)
        if (!grid[y][x]) empties.push([x, y]);
    if (!empties.length) return;
    var pick = empties[(Math.random() * empties.length) | 0];
    // don't respawn right under the player
    if (Math.abs(pick[0] + 0.5 - player.x) < 1 && Math.abs(pick[1] + 0.5 - player.y) < 1) return;
    grid[pick[1]][pick[0]] = makeIce(pick[0], pick[1], n);
  }

  function waveConfig(n) {
    var quota = 15 + n * 5;
    var time = Math.min(60, 34 + n * 2);
    return { quota: quota, time: time };
  }

  // ---------- Breaking ice ----------
  function breakIce(ice, isRage) {
    var def = ICE_TYPES[ice.type];
    grid[ice.y][ice.x] = null;

    var mult = comboMultiplier();
    var pts = Math.round(def.points * mult);
    state.score += pts;
    state.destroyed++;

    // combo
    state.combo++;
    state.comboTimer = COMBO_WINDOW;
    if (mult > state.bestCombo) state.bestCombo = mult;
    if (state.combo > 1 && state.combo % 4 === 0) Sound.comboUp(state.combo);

    // rage
    addRage(def.rage * (1 + (mult - 1) * 0.15));

    // effects
    var wx = ice.x + 0.5, wy = ice.y + 0.5;
    var cols = [def.top, def.color, "#ffffff"];
    Vox.spawnShards(wx, wy, H_ICE * 0.6, isRage ? 16 : 10, cols, { speed: isRage ? 5 : 3.4, up: isRage ? 5 : 3.6, size: isRage ? 9 : 7 });
    Vox.spawnText(wx, wy, H_ICE + 0.4, "+" + pts, ice.type === "fish" ? "#ffd75e" : "#dff4ff", { size: ice.type === "fish" ? 24 : 18 });
    if (ice.type === "fish") {
      Sound.fish();
      Vox.spawnText(wx, wy, H_ICE + 0.9, "FISH!", "#ffd75e", { size: 20 });
    } else {
      Sound.shatter(state.combo);
    }
    Vox.shake(isRage ? 5 : 2.2);
  }

  function damageIce(ice, dmg, isRage) {
    ice.hp -= dmg;
    ice.crack = 1 - ice.hp / ice.maxHp;
    ice.spawnT = 0.12; // little flinch
    if (ice.hp <= 0) {
      breakIce(ice, isRage);
    } else {
      Sound.crack(state.combo);
      var def = ICE_TYPES[ice.type];
      Vox.spawnShards(ice.x + 0.5, ice.y + 0.5, H_ICE * 0.7, 4, [def.top, "#ffffff"], { speed: 2.2, up: 2.4, size: 5 });
    }
  }

  function comboMultiplier() {
    return Math.min(8, 1 + Math.floor(state.combo / 4));
  }

  function addRage(amount) {
    if (state.rageReady) return;
    state.rage += amount;
    if (state.rage >= 100) {
      state.rage = 100;
      if (!state.rageReady) {
        state.rageReady = true;
        Sound.rageReady();
        showBanner("RAGE READY!", false);
      }
    }
  }
  // ---------- Slam & Rage ----------
  function doSlam() {
    if (state.slamCd > 0) return;
    state.slamCd = SLAM_COOLDOWN;
    player.slamAnim = 0.001;
    player.wingFlap = 1;
    Sound.slam();
    Vox.spawnRipple(player.x, player.y, "#bfeaff", { maxR: SLAM_RADIUS + 0.6, life: 0.35, width: 3 });

    var hit = 0;
    var px = player.x, py = player.y;
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var ice = grid[y][x];
        if (!ice) continue;
        var dx = (x + 0.5) - px, dy = (y + 0.5) - py;
        if (Math.sqrt(dx * dx + dy * dy) <= SLAM_RADIUS) {
          damageIce(ice, 1, false);
          hit++;
        }
      }
    }
    if (hit === 0) Sound.whiff();
    // small rage for effort even on a whiff-free hit
    if (hit > 0) Vox.shake(1.5);
  }

  function doRage() {
    if (!state.rageReady) return;
    state.rageReady = false;
    state.rage = 0;
    state.hitStop = 0.12;
    rageTint = 1;
    Sound.rage();
    Vox.shake(24);
    Vox.spawnRipple(player.x, player.y, "#ff3d6e", { maxR: RAGE_RADIUS + 1.5, life: 0.6, width: 6 });
    Vox.spawnRipple(player.x, player.y, "#ffd75e", { maxR: RAGE_RADIUS, life: 0.5, width: 4 });
    showBanner("BREAK THE ICE!!", true);
    rageFlash();
    scatterBirds();
    owl.hop = 1;

    var cleared = 0;
    var bonus = 0;
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var ice = grid[y][x];
        if (!ice) continue;
        var dx = (x + 0.5) - player.x, dy = (y + 0.5) - player.y;
        if (Math.sqrt(dx * dx + dy * dy) <= RAGE_RADIUS) {
          var def = ICE_TYPES[ice.type];
          bonus += def.points;
          cleared++;
          grid[y][x] = null;
          state.destroyed++;
          Vox.spawnShards(x + 0.5, y + 0.5, H_ICE * 0.6, 14, [def.top, def.color, "#ff8a3d", "#ffffff"], { speed: 6, up: 6, size: 9 });
        }
      }
    }
    var total = bonus + 200 + cleared * 25;
    state.score += total;
    Vox.spawnText(player.x, player.y, H_ICE + 1.4, "+" + total, "#ff3d6e", { size: 34, life: 1.4, rise: 1.8 });
    if (cleared === 0) {
      Vox.spawnText(player.x, player.y, H_ICE + 1.2, "NO ICE LEFT?!", "#ffd75e", { size: 20 });
    }
  }

  function rageFlash() {
    rageFlashEl.classList.remove("on");
    // force reflow so the animation restarts
    void rageFlashEl.offsetWidth;
    rageFlashEl.classList.add("on");
  }

  function scatterBirds() {
    var n = 7;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      birds.push({
        x: player.x, y: player.y, z: 0.8,
        vx: Math.cos(a) * rand(3, 7),
        vy: Math.sin(a) * rand(3, 7),
        vz: rand(4, 8),
        rot: Math.random() * Math.PI,
        life: rand(1.0, 1.6), maxLife: 1.6,
        color: Math.random() < 0.5 ? "#2a3550" : "#4a5878"
      });
    }
  }

  // ---------- Wave / game flow ----------
  function startWave(n) {
    state.wave = n;
    var cfg = waveConfig(n);
    state.quota = cfg.quota;
    state.timeLimit = cfg.time;
    state.timeLeft = cfg.time;
    state.destroyed = 0;
    state.combo = 0;
    state.comboTimer = 0;
    buildField(n);
    player.x = COLS / 2; player.y = ROWS / 2;
    player.baseZ = 0; player.targetZ = 0;
    Vox.autoFit(COLS, ROWS);
    state.phase = "intro";
    state.phaseTimer = 1.3;
    showBanner("WAVE " + n, false);
    updateHUD(true);
  }

  function waveCleared() {
    state.phase = "clear";
    state.phaseTimer = 1.7;
    var bonus = Math.round(state.timeLeft) * 10;
    state.score += bonus;
    Sound.waveClear();
    showBanner("WAVE CLEAR  +" + bonus, false);
    Vox.spawnRipple(player.x, player.y, "#6dffb0", { maxR: 6, life: 0.7, width: 5 });
  }

  function loseLife() {
    state.lives--;
    Sound.lifeLost();
    Vox.shake(14);
    updateHUD(true);
    if (state.lives <= 0) {
      gameOver();
    } else {
      showBanner("LIFE LOST", true);
      state.phase = "intro";
      state.phaseTimer = 1.3;
      var cfg = waveConfig(state.wave);
      state.quota = cfg.quota;
      state.timeLimit = cfg.time;
      state.timeLeft = cfg.time;
      state.destroyed = 0;
      state.combo = 0;
      buildField(state.wave);
    }
  }

  function gameOver() {
    state.phase = "over";
    Sound.gameOver();
    var isBest = state.score > state.high;
    if (isBest) { state.high = state.score; saveHigh(); }
    el.finalScore.textContent = state.score;
    el.finalWave.textContent = state.wave;
    el.finalCombo.textContent = "x" + state.bestCombo;
    el.finalHigh.textContent = state.high;
    el.newBest.hidden = !isBest;
    el.overQuip.textContent = OVER_QUIPS[(Math.random() * OVER_QUIPS.length) | 0];
    showScreen("over");
    overlay.classList.add("dim");
    hud.classList.remove("on");
    touchEl.classList.remove("on");
  }

  function startGame() {
    Sound.unlock();
    Sound.startMusic();
    state.mode = "game";
    state.score = 0;
    state.lives = 3;
    state.wave = 1;
    state.rage = 0;
    state.rageReady = false;
    state.combo = 0;
    state.bestCombo = 1;
    birds.length = 0;
    Vox.clear();
    overlay.classList.remove("dim");
    hideScreens();
    hud.classList.add("on");
    if (isTouch) touchEl.classList.add("on");
    startWave(1);
  }

  function toTitle() {
    state.mode = "attract";
    state.phase = "idle";
    Sound.stopMusic();
    birds.length = 0;
    Vox.clear();
    buildField(1);
    player.x = COLS / 2; player.y = ROWS / 2;
    Vox.autoFit(COLS, ROWS);
    showScreen("attract");
    overlay.classList.remove("dim");
    hud.classList.remove("on");
    touchEl.classList.remove("on");
    state.rage = 0;
    state.rageReady = false;
  }
  // ---------- Screens / banners / HUD ----------
  function hideScreens() {
    screenAttract.classList.remove("active");
    screenPause.classList.remove("active");
    screenOver.classList.remove("active");
  }

  function showScreen(which) {
    hideScreens();
    if (which === "attract") screenAttract.classList.add("active");
    if (which === "pause") screenPause.classList.add("active");
    if (which === "over") screenOver.classList.add("active");
  }

  var bannerTimeout = null;
  function showBanner(text, isRage) {
    bannerEl.textContent = text;
    bannerEl.classList.toggle("rage", !!isRage);
    bannerEl.classList.remove("show");
    void bannerEl.offsetWidth; // restart animation
    bannerEl.classList.add("show");
    if (bannerTimeout) clearTimeout(bannerTimeout);
    bannerTimeout = setTimeout(function () { bannerEl.classList.remove("show"); }, 1500);
  }

  var hudCache = {};
  function updateHUD(force) {
    if (force) hudCache = {};
    if (hudCache.score !== state.score) {
      hudCache.score = state.score;
      el.score.textContent = state.score;
      el.high.textContent = Math.max(state.high, state.score);
    }
    if (hudCache.wave !== state.wave) {
      hudCache.wave = state.wave;
      el.wave.textContent = state.wave;
    }
    if (hudCache.broken !== state.destroyed) {
      hudCache.broken = state.destroyed;
      el.broken.textContent = state.destroyed;
      el.quota.textContent = state.quota;
    }
    // timer bar
    var frac = clamp(state.timeLeft / state.timeLimit, 0, 1);
    el.timerFill.style.width = (frac * 100).toFixed(1) + "%";
    el.timerFill.classList.toggle("low", frac < 0.25);
    // lives
    if (hudCache.lives !== state.lives) {
      hudCache.lives = state.lives;
      el.lives.innerHTML = "";
      for (var i = 0; i < 3; i++) {
        var d = document.createElement("div");
        d.className = "life" + (i < state.lives ? "" : " lost");
        el.lives.appendChild(d);
      }
    }
    // combo
    var mult = comboMultiplier();
    if (state.combo >= 2) {
      el.combo.classList.add("on");
      if (hudCache.mult !== mult) {
        hudCache.mult = mult;
        el.comboVal.textContent = "x" + mult;
        el.combo.classList.remove("pop");
        void el.combo.offsetWidth;
        el.combo.classList.add("pop");
      }
    } else {
      el.combo.classList.remove("on");
      hudCache.mult = 1;
    }
    // rage
    el.rageFill.style.width = state.rage.toFixed(1) + "%";
    el.rageWrap.classList.toggle("ready", state.rageReady);
    var hint = state.rageReady ? "PRESS SHIFT — BREAK THE ICE" : "SLAM ICE TO CHARGE";
    if (hudCache.hint !== hint) { hudCache.hint = hint; el.rageHint.textContent = hint; }
    var tr = document.getElementById("touchRage");
    if (tr) tr.classList.toggle("ready", state.rageReady);
  }

  // attract speech bubble cycling
  var quoteIndex = 0;
  function cycleQuote() {
    if (state.mode !== "attract") return;
    bubbleEl.style.opacity = "0";
    setTimeout(function () {
      quoteIndex = (quoteIndex + 1) % THERAPY_QUOTES.length;
      bubbleEl.textContent = THERAPY_QUOTES[quoteIndex];
      bubbleEl.style.opacity = "1";
    }, 300);
  }
  setInterval(cycleQuote, 3600);
  // ---------- Input ----------
  function anyMovementKey() {
    return keys["arrowup"] || keys["arrowdown"] || keys["arrowleft"] || keys["arrowright"] ||
      keys["w"] || keys["a"] || keys["s"] || keys["d"];
  }

  window.addEventListener("keydown", function (e) {
    var k = e.key.toLowerCase();
    // prevent page scroll on game keys
    if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].indexOf(k) >= 0) e.preventDefault();
    if (keys[k]) return; // ignore repeat for edge-triggered actions
    keys[k] = true;

    if (k === "m") { toggleMute(); return; }

    if (state.mode === "attract") {
      if (k === "enter" || k === " ") { startGame(); }
      return;
    }
    if (state.phase === "over") {
      if (k === "enter" || k === " ") { startGame(); }
      return;
    }
    if (k === "p" || k === "escape") { togglePause(); return; }
    if (state.phase === "paused") {
      if (k === "enter" || k === " ") { togglePause(); }
      return;
    }
    if (k === "shift") { doRage(); }
  });

  window.addEventListener("keyup", function (e) {
    keys[e.key.toLowerCase()] = false;
  });

  // Mouse: click canvas to slam (or start from attract)
  canvas.addEventListener("pointerdown", function (e) {
    Sound.unlock();
    if (state.mode === "attract") { startGame(); return; }
    if (state.phase === "over") { return; }
    if (state.phase === "paused") { return; }
    if (state.phase === "play") { doSlam(); }
  });

  function toggleMute() {
    var m = Sound.toggleMute();
    el.muteBtn.classList.toggle("muted", m);
    el.muteBtn.setAttribute("aria-label", m ? "Unmute sound" : "Mute sound");
  }

  function togglePause() {
    if (state.mode !== "game") return;
    if (state.phase === "paused") {
      state.phase = state.prevPhase || "play";
      overlay.classList.remove("dim");
      hideScreens();
      hud.classList.add("on");
      if (isTouch) touchEl.classList.add("on");
    } else if (state.phase === "play" || state.phase === "intro" || state.phase === "clear") {
      state.prevPhase = state.phase;
      state.phase = "paused";
      overlay.classList.add("dim");
      showScreen("pause");
      hud.classList.remove("on");
      touchEl.classList.remove("on");
    }
  }

  // Buttons
  document.getElementById("resumeBtn").addEventListener("click", function () { Sound.ui(); togglePause(); });
  document.getElementById("quitBtn").addEventListener("click", function () { Sound.ui(); toTitle(); });
  document.getElementById("retryBtn").addEventListener("click", function () { Sound.ui(); startGame(); });
  document.getElementById("titleBtn").addEventListener("click", function () { Sound.ui(); toTitle(); });
  el.pauseBtn.addEventListener("click", function () { Sound.ui(); togglePause(); });
  el.muteBtn.addEventListener("click", function () { Sound.unlock(); toggleMute(); });

  // Attract screen: click anywhere to start
  screenAttract.addEventListener("pointerdown", function () { Sound.unlock(); startGame(); });

  // ---------- Touch controls ----------
  var stickZone = document.getElementById("stickZone");
  var stickBase = document.getElementById("stickBase");
  var stickKnob = document.getElementById("stickKnob");
  var stickId = null, stickOrigin = { x: 0, y: 0 };

  function showStick(x, y) {
    stickBase.style.left = x + "px";
    stickBase.style.top = y + "px";
    stickBase.classList.add("on");
  }
  function moveStick(x, y) {
    var dx = x - stickOrigin.x, dy = y - stickOrigin.y;
    var max = 55;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    stickKnob.style.left = "calc(50% + " + dx + "px)";
    stickKnob.style.top = "calc(50% + " + dy + "px)";
    touchInput.x = dx / max;
    touchInput.y = -dy / max; // screen up = positive
    touchInput.active = true;
  }
  function hideStick() {
    stickBase.classList.remove("on");
    stickKnob.style.left = "50%";
    stickKnob.style.top = "50%";
    touchInput.active = false;
    touchInput.x = 0; touchInput.y = 0;
    stickId = null;
  }

  stickZone.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    Sound.unlock();
    stickId = e.pointerId;
    stickOrigin.x = e.clientX; stickOrigin.y = e.clientY;
    showStick(e.clientX, e.clientY);
    moveStick(e.clientX, e.clientY);
    stickZone.setPointerCapture(e.pointerId);
  });
  stickZone.addEventListener("pointermove", function (e) {
    if (e.pointerId !== stickId) return;
    moveStick(e.clientX, e.clientY);
  });
  stickZone.addEventListener("pointerup", function (e) { if (e.pointerId === stickId) hideStick(); });
  stickZone.addEventListener("pointercancel", function (e) { if (e.pointerId === stickId) hideStick(); });

  document.getElementById("touchSlam").addEventListener("pointerdown", function (e) {
    e.preventDefault(); Sound.unlock();
    if (state.mode === "attract") { startGame(); return; }
    if (state.phase === "play") doSlam();
  });
  document.getElementById("touchRage").addEventListener("pointerdown", function (e) {
    e.preventDefault(); Sound.unlock();
    if (state.phase === "play") doRage();
  });

  if (isTouch) {
    // touch devices get the on-screen controls whenever playing
  }
  // ---------- Player update ----------
  var demoInput = { x: 0, y: 0, active: false };
  state.demoTarget = null;
  state.demoTimer = 0;

  function getMoveInput(isDemo) {
    var ix = 0, iy = 0;
    if (!isDemo) {
      if (keys["arrowleft"] || keys["a"]) ix -= 1;
      if (keys["arrowright"] || keys["d"]) ix += 1;
      if (keys["arrowup"] || keys["w"]) iy += 1;
      if (keys["arrowdown"] || keys["s"]) iy -= 1;
      if (touchInput.active) { ix += touchInput.x; iy += touchInput.y; }
    } else if (demoInput.active) {
      ix += demoInput.x; iy += demoInput.y;
    }
    var len = Math.sqrt(ix * ix + iy * iy);
    if (len > 1) { ix /= len; iy /= len; }
    return { x: ix, y: iy };
  }

  function updatePlayer(dt, isDemo) {
    var inp = getMoveInput(isDemo);
    // screen-relative -> world direction (keeps iso movement intuitive)
    var wdx = (inp.x - inp.y) / 2;
    var wdy = -(inp.x + inp.y) / 2;
    var wl = Math.sqrt(wdx * wdx + wdy * wdy);
    if (wl > 0.001) { wdx /= wl; wdy /= wl; } else { wdx = 0; wdy = 0; }
    player.vx = wdx * MOVE_SPEED;
    player.vy = wdy * MOVE_SPEED;
    player.moving = (wdx !== 0 || wdy !== 0);
    player.x = clamp(player.x + player.vx * dt, 0.35, COLS - 0.35);
    player.y = clamp(player.y + player.vy * dt, 0.35, ROWS - 0.35);
    if (player.moving) player.faceX = clamp((player.vx - player.vy) / MOVE_SPEED, -1, 1);

    // stand on top of ice, sink to water level over open cells
    var cx = clamp(Math.floor(player.x), 0, COLS - 1);
    var cy = clamp(Math.floor(player.y), 0, ROWS - 1);
    player.targetZ = grid[cy][cx] ? H_ICE : 0;
    player.baseZ += (player.targetZ - player.baseZ) * Math.min(1, dt * 14);

    // slam hop animation
    if (player.slamAnim > 0) {
      player.slamAnim += dt;
      var dur = 0.32;
      if (player.slamAnim >= dur) { player.slamAnim = 0; player.zOff = 0; }
      else { player.zOff = Math.sin((player.slamAnim / dur) * Math.PI) * 0.5; }
    } else {
      player.zOff = 0;
    }
    player.wingFlap = Math.max(0, player.wingFlap - dt * 3);
    player.bob += dt * (player.moving ? 13 : 3);
  }

  function updateDemo(dt) {
    if (!state.demoTarget || state.demoTimer <= 0) {
      var cell = null, tries = 0;
      while (tries < 40) {
        var x = (Math.random() * COLS) | 0, y = (Math.random() * ROWS) | 0;
        if (grid[y][x]) { cell = { x: x + 0.5, y: y + 0.5 }; break; }
        tries++;
      }
      state.demoTarget = cell || { x: COLS / 2, y: ROWS / 2 };
      state.demoTimer = rand(1.0, 2.2);
    }
    state.demoTimer -= dt;
    var tx = state.demoTarget.x - player.x, ty = state.demoTarget.y - player.y;
    var d = Math.sqrt(tx * tx + ty * ty);
    demoInput.active = true;
    if (d > 0.35) {
      var wdx = tx / d, wdy = ty / d;
      demoInput.x = wdx - wdy;
      demoInput.y = -(wdx + wdy);
    } else {
      demoInput.x = 0; demoInput.y = 0;
    }
    if (d < 1.25 && state.slamCd <= 0) doSlam();
    if (state.rageReady && Math.random() < 0.02) doRage();
  }
  // ---------- Ambient systems ----------
  function updateIceAnims(dt) {
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var ice = grid[y] && grid[y][x];
        if (!ice) continue;
        if (ice.spawnT > 0) ice.spawnT = Math.max(0, ice.spawnT - dt);
        ice.wobble += dt * 1.6;
        if (ice.birth != null) ice.birth += dt;
      }
    }
  }

  function updateBirds(dt) {
    for (var i = birds.length - 1; i >= 0; i--) {
      var b = birds[i];
      b.life -= dt;
      if (b.life <= 0) { birds.splice(i, 1); continue; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.vz -= 3 * dt;
      b.vx *= (1 - 0.6 * dt); b.vy *= (1 - 0.6 * dt);
      b.rot += dt * 10;
    }
  }

  function updateOwl(dt) {
    if (owl.hop > 0) owl.hop = Math.max(0, owl.hop - dt * 2.2);
    owl.blink -= dt;
    if (owl.blink < -3) owl.blink = 0.15;
  }

  function initSnow() {
    snow.length = 0;
    for (var i = 0; i < 70; i++) {
      snow.push({
        x: Math.random() * 2000, y: Math.random() * 1200,
        vx: rand(-12, 12), vy: rand(18, 55),
        size: rand(1, 3), alpha: rand(0.2, 0.7),
        drift: Math.random() * Math.PI * 2
      });
    }
  }

  function updateSnow(dt) {
    var W = Vox.W, H = Vox.H;
    for (var i = 0; i < snow.length; i++) {
      var s = snow[i];
      s.drift += dt;
      s.x += (s.vx + Math.sin(s.drift) * 8) * dt;
      s.y += s.vy * dt;
      if (s.y > H + 5) { s.y = -5; s.x = Math.random() * W; }
      if (s.x > W + 5) s.x = -5;
      if (s.x < -5) s.x = W + 5;
    }
  }

  function updateEffects(dt) {
    Vox.updateParticles(dt);
    Vox.updateTexts(dt);
    Vox.updateRipples(dt);
    updateBirds(dt);
  }

  // ---------- Master update ----------
  function update(dt) {
    state.time += dt;
    if (state.hitStop > 0) { state.hitStop -= dt; return; }

    updateIceAnims(dt);
    updateEffects(dt);
    updateOwl(dt);
    updateSnow(dt);

    if (state.mode === "attract") {
      updateDemo(dt);
      updatePlayer(dt, true);
      state.slamCd = Math.max(0, state.slamCd - dt);
      state.respawnTimer -= dt;
      if (state.respawnTimer <= 0) { state.respawnTimer = RESPAWN_INTERVAL; respawnIce(1); }
      return;
    }

    if (state.phase === "intro") {
      state.phaseTimer -= dt;
      updatePlayer(dt, false);
      state.slamCd = Math.max(0, state.slamCd - dt);
      if (state.phaseTimer <= 0) state.phase = "play";
      return;
    }
    if (state.phase === "clear") {
      state.phaseTimer -= dt;
      updatePlayer(dt, false);
      if (state.phaseTimer <= 0) startWave(state.wave + 1);
      return;
    }
    if (state.phase === "paused" || state.phase === "over") return;

    if (state.phase === "play") {
      updatePlayer(dt, false);
      state.slamCd = Math.max(0, state.slamCd - dt);
      if (keys[" "] && state.slamCd <= 0) doSlam();
      if (state.comboTimer > 0) {
        state.comboTimer -= dt;
        if (state.comboTimer <= 0) state.combo = 0;
      }
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) { state.timeLeft = 0; loseLife(); return; }
      if (state.destroyed >= state.quota) { waveCleared(); return; }
      state.respawnTimer -= dt;
      if (state.respawnTimer <= 0) { state.respawnTimer = RESPAWN_INTERVAL; respawnIce(state.wave); }
    }
  }
  // ---------- Rendering: environment ----------
  var rageTint = 0;

  function drawBackground() {
    var ctx = Vox.ctx, W = Vox.W, H = Vox.H;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#101d3a");
    g.addColorStop(0.5, "#0b1428");
    g.addColorStop(1, "#060b18");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W / 2, H * 0.52, 40, W / 2, H * 0.52, Math.max(W, H) * 0.62);
    rg.addColorStop(0, "rgba(70,130,190,0.20)");
    rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  }

  function drawGround() {
    // snowy shore border
    Vox.drawDiamond(-1.9, -1.9, -0.14, COLS + 3.8, ROWS + 3.8, "#dcecf7");
    Vox.drawDiamond(-1.5, -1.5, -0.12, COLS + 3.0, ROWS + 3.0, "#c3dcec");
    // frozen pond water
    Vox.drawDiamond(-0.55, -0.55, -0.06, COLS + 1.1, ROWS + 1.1, "#123c63");
    Vox.drawDiamond(-0.25, -0.25, -0.05, COLS + 0.5, ROWS + 0.5, "#16486f");
    // subtle shimmer bands
    var shimA = 0.10 + Math.sin(state.time * 1.3) * 0.04;
    Vox.drawDiamond(0.4, 1.2 + Math.sin(state.time * 0.7) * 0.3, -0.04, COLS - 1.2, 1.1, "#7fd7ff", { alpha: shimA });
    Vox.drawDiamond(1.0, ROWS - 2.6 + Math.cos(state.time * 0.6) * 0.3, -0.04, COLS - 2.4, 0.9, "#7fd7ff", { alpha: shimA });
  }

  function drawSnow() {
    var ctx = Vox.ctx;
    ctx.save();
    for (var i = 0; i < snow.length; i++) {
      var s = snow[i];
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = "#eaf6ff";
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawRageTint() {
    if (rageTint <= 0.01) return;
    var ctx = Vox.ctx, W = Vox.W, H = Vox.H;
    var g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, "rgba(255,61,110,0)");
    g.addColorStop(1, "rgba(255,61,110," + (0.4 * rageTint).toFixed(3) + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function drawShadow(px, py, z, shrink) {
    var s = 1 - (shrink || 0);
    Vox.drawDiamond(px - 0.3 * s, py - 0.26 * s, z + 0.012, 0.6 * s, 0.52 * s, "rgba(6,14,30,0.35)");
  }
  // ---------- Rendering: voxel entities ----------
  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function drawIce(ice) {
    var def = ICE_TYPES[ice.type];
    var birth = ice.birth == null ? 1 : ice.birth;
    var pop = easeOutBack(clamp(birth / 0.3, 0.001, 1));
    var h = H_ICE * pop;
    var inset = 0.07;
    var col = def.color, top = def.top;
    if (ice.spawnT > 0) { top = "#ffffff"; col = Vox.shade(def.color, 0.35); }
    // damaged ice looks darker / frosted
    if (ice.crack > 0) { col = Vox.shade(def.color, -0.12); top = Vox.shade(def.top, -0.05); }
    Vox.drawBox(ice.x + inset, ice.y + inset, 0, 1 - inset * 2, 1 - inset * 2, h, col, { topColor: top });
    if (ice.crack > 0) drawCracks(ice, h);
    if (ice.type === "fish") drawFish(ice, h);
  }

  function drawCracks(ice, h) {
    var ctx = Vox.ctx;
    var cx = ice.x + 0.5, cy = ice.y + 0.5;
    ctx.strokeStyle = "rgba(16,44,72,0.6)";
    ctx.lineWidth = Math.max(1, 1.4 * Vox.scale);
    ctx.lineCap = "round";
    var seeds = [[0.34, 0.30], [-0.36, 0.12], [0.10, -0.40], [0.36, -0.18], [-0.14, 0.38]];
    var c = Vox.project(cx, cy, h + 0.012);
    for (var i = 0; i < 3; i++) {
      var s = seeds[(i + ((ice.x * 7 + ice.y * 13) | 0)) % seeds.length];
      var b = Vox.project(cx + s[0] * 0.5, cy + s[1] * 0.5, h + 0.012);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo((c.x + b.x) / 2 + (b.y - c.y) * 0.08, (c.y + b.y) / 2);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  function drawFish(ice, h) {
    var cx = ice.x + 0.5, cy = ice.y + 0.5;
    var wig = Math.sin(state.time * 4 + ice.wobble) * 0.03;
    Vox.drawBox(cx - 0.16, cy - 0.07 + wig, h + 0.01, 0.30, 0.14, 0.09, "#ff9d3b", { edge: false });
    Vox.drawBox(cx - 0.24, cy - 0.05 + wig, h + 0.01, 0.09, 0.10, 0.11, "#ff7b1c", { edge: false });
    Vox.drawBox(cx + 0.06, cy - 0.02 + wig, h + 0.05, 0.04, 0.04, 0.04, "#10141c", { edge: false });
  }
  function drawPenguin() {
    var px = player.x, py = player.y;
    var hop = player.moving ? Math.abs(Math.sin(player.bob)) * 0.06 : 0;
    var z = player.baseZ + player.zOff + hop;
    var fx = player.faceX * 0.05;
    var flap = player.wingFlap;

    // shadow stays on the surface below (grows when grounded, shrinks mid-hop)
    drawShadow(px, py, player.baseZ, clamp(player.zOff * 0.8, 0, 0.6));

    // feet
    Vox.drawBox(px - 0.26, py + 0.04, z, 0.20, 0.26, 0.09, "#ff9d3b", { edge: false });
    Vox.drawBox(px + 0.06, py + 0.04, z, 0.20, 0.26, 0.09, "#ff9d3b", { edge: false });
    // body
    Vox.drawBox(px - 0.32, py - 0.28, z + 0.06, 0.64, 0.56, 0.50, "#26324a");
    // belly (white front)
    Vox.drawBox(px - 0.15, py - 0.02, z + 0.08, 0.34, 0.34, 0.42, "#eef4f8", { edge: false });
    // wings (flap on slam)
    var wz = z + 0.20 + flap * 0.28;
    Vox.drawBox(px - 0.44, py - 0.16, wz, 0.11, 0.36, 0.34, "#1b2436", { edge: false });
    Vox.drawBox(px + 0.33, py - 0.16, wz, 0.11, 0.36, 0.34, "#1b2436", { edge: false });
    // head
    Vox.drawBox(px - 0.26, py - 0.22, z + 0.56, 0.52, 0.46, 0.42, "#26324a");
    // face patch
    Vox.drawBox(px - 0.12 + fx, py - 0.02, z + 0.60, 0.30, 0.30, 0.32, "#eef4f8", { edge: false });
    // eyes
    Vox.drawBox(px - 0.02 + fx, py + 0.16, z + 0.80, 0.07, 0.07, 0.10, "#10141c", { edge: false });
    Vox.drawBox(px + 0.15 + fx, py + 0.09, z + 0.80, 0.07, 0.07, 0.10, "#10141c", { edge: false });
    // beak
    Vox.drawBox(px + 0.05 + fx, py + 0.20, z + 0.66, 0.16, 0.14, 0.10, "#ff9d3b", { edge: false });
  }

  function drawOwl() {
    var ox = owl.x, oy = owl.y;
    var hop = Math.sin(clamp(owl.hop, 0, 1) * Math.PI) * 0.45;
    var z = hop;
    // perch stool
    Vox.drawBox(ox - 0.30, oy - 0.30, -0.10, 0.60, 0.60, 0.34, "#9fb8cc");
    // body
    Vox.drawBox(ox - 0.28, oy - 0.24, z + 0.24, 0.56, 0.48, 0.60, "#8a6b4f");
    // belly
    Vox.drawBox(ox - 0.14, oy + 0.00, z + 0.27, 0.30, 0.28, 0.40, "#d9c3a3", { edge: false });
    // head
    Vox.drawBox(ox - 0.24, oy - 0.20, z + 0.84, 0.48, 0.40, 0.40, "#8a6b4f");
    // face disc
    Vox.drawBox(ox - 0.15, oy + 0.02, z + 0.88, 0.30, 0.26, 0.30, "#e8d6b8", { edge: false });
    var blink = owl.blink > 0;
    if (!blink) {
      Vox.drawBox(ox - 0.09, oy + 0.14, z + 1.00, 0.11, 0.08, 0.13, "#ffd23e", { edge: false });
      Vox.drawBox(ox + 0.06, oy + 0.10, z + 1.00, 0.11, 0.08, 0.13, "#ffd23e", { edge: false });
      Vox.drawBox(ox - 0.05, oy + 0.18, z + 1.02, 0.05, 0.04, 0.07, "#10141c", { edge: false });
      Vox.drawBox(ox + 0.10, oy + 0.14, z + 1.02, 0.05, 0.04, 0.07, "#10141c", { edge: false });
    } else {
      Vox.drawBox(ox - 0.09, oy + 0.14, z + 1.04, 0.11, 0.08, 0.03, "#6b5138", { edge: false });
      Vox.drawBox(ox + 0.06, oy + 0.10, z + 1.04, 0.11, 0.08, 0.03, "#6b5138", { edge: false });
    }
    // beak
    Vox.drawBox(ox + 0.00, oy + 0.16, z + 0.92, 0.08, 0.08, 0.10, "#ff9d3b", { edge: false });
    // ear tufts
    Vox.drawBox(ox - 0.20, oy - 0.14, z + 1.24, 0.10, 0.10, 0.14, "#6b5138", { edge: false });
    Vox.drawBox(ox + 0.12, oy - 0.14, z + 1.24, 0.10, 0.10, 0.14, "#6b5138", { edge: false });
  }

  function drawBird(b) {
    var a = clamp(b.life / b.maxLife, 0, 1);
    var w = Math.sin(b.rot) * 0.10;
    Vox.drawBox(b.x - 0.12, b.y - 0.10, b.z, 0.24, 0.20, 0.16, b.color, { edge: false, alpha: a });
    Vox.drawBox(b.x - 0.26, b.y - 0.06, b.z + w, 0.14, 0.14, 0.06, Vox.shade(b.color, -0.2), { edge: false, alpha: a });
    Vox.drawBox(b.x + 0.12, b.y - 0.06, b.z - w, 0.14, 0.14, 0.06, Vox.shade(b.color, -0.2), { edge: false, alpha: a });
    Vox.drawBox(b.x + 0.10, b.y + 0.02, b.z + 0.04, 0.05, 0.05, 0.05, "#ff9d3b", { edge: false, alpha: a });
  }
  // ---------- Scene composition ----------
  function render() {
    drawBackground();
    drawGround();

    // depth-sorted world items (painter's algorithm)
    var items = [];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var ice = grid[y][x];
        if (ice) items.push({ d: x + y, ice: ice });
      }
    }
    items.push({ d: player.x + player.y + 0.002, penguin: true });
    items.push({ d: owl.x + owl.y, owl: true });
    for (var i = 0; i < birds.length; i++) items.push({ d: birds[i].x + birds[i].y, bird: birds[i] });
    items.sort(function (a, b) { return a.d - b.d; });

    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (it.ice) drawIce(it.ice);
      else if (it.penguin) drawPenguin();
      else if (it.owl) drawOwl();
      else if (it.bird) drawBird(it.bird);
    }

    Vox.drawRipples();
    Vox.drawParticles();
    Vox.drawTexts();
    drawSnow();
    drawRageTint();
  }

  // ---------- Main loop ----------
  var lastT = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    var dt = (t - lastT) / 1000;
    lastT = t;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;

    Vox.beginFrame(dt);
    update(dt);
    rageTint = Math.max(0, rageTint - dt * 1.5);
    render();
    if (state.mode === "game") updateHUD(false);
  }

  // ---------- Boot ----------
  function boot() {
    Vox.init(canvas);
    loadHigh();
    el.high.textContent = state.high;
    owl.x = -1.2;
    owl.y = ROWS + 0.3;
    buildField(1);
    initSnow();
    Vox.autoFit(COLS, ROWS);
    showScreen("attract");
    overlay.classList.remove("dim");
    hud.classList.remove("on");
    el.muteBtn.textContent = "♪";

    window.addEventListener("resize", function () {
      Vox.autoFit(COLS, ROWS);
    });

    // pause when the tab is hidden
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && state.mode === "game" && (state.phase === "play" || state.phase === "intro")) {
        togglePause();
      }
    });

    requestAnimationFrame(function (t) { lastT = t; requestAnimationFrame(loop); });
  }

  boot();
})();