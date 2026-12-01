// ============================================================
// KNIT THY ARMOR - Medieval Knitting Quest
// ============================================================
(function() {
  "use strict";

  // --- Canvas Setup ---
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  // --- UI Elements ---
  const attractOverlay = document.getElementById("attract-overlay");
  const hud = document.getElementById("hud");
  const knitOverlay = document.getElementById("knit-overlay");
  const dragonOverlay = document.getElementById("dragon-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const endOverlay = document.getElementById("end-overlay");
  const victoryOverlay = document.getElementById("victory-overlay");
  const zoneOverlay = document.getElementById("zone-overlay");
  const attractKnightCanvas = document.getElementById("attract-knight");
  const attractCtx = attractKnightCanvas.getContext("2d");

  // --- Game States ---
  const STATE = { ATTRACT: "attract", EXPLORE: "explore", KNIT: "knit", BOSS: "boss", PAUSED: "paused", GAMEOVER: "gameover", VICTORY: "victory", ZONE_TRANSITION: "zone" };
  let gameState = STATE.ATTRACT;

  // --- Zone Definitions ---
  const ZONES = {
    village: { name: "VILLAGE SQUARE", color1: "#3a2f1e", color2: "#4a3f2e", pathColor: "#6b5c42", connections: ["forest", "mountain", "river", "cave", "dragon_lair"] },
    forest: { name: "FOREST GLADE", color1: "#1a3a1a", color2: "#2a4a2a", pathColor: "#4a6a3a", connections: ["village"] },
    mountain: { name: "IRON MOUNTAIN", color1: "#3a3a3a", color2: "#505050", pathColor: "#707070", connections: ["village"] },
    river: { name: "CRYSTAL RIVER", color1: "#1a2a4a", color2: "#2a3a5a", pathColor: "#4a6a8a", connections: ["village"] },
    cave: { name: "EMBER CAVE", color1: "#3a1a0a", color2: "#5a2a1a", pathColor: "#7a3a2a", connections: ["village"] },
    dragon_lair: { name: "DRAGON LAIR", color1: "#2a0a0a", color2: "#4a1a1a", pathColor: "#6a2a2a", connections: ["village"] }
  };

  const YARN_COLORS = { green: { zone: "forest", label: "Forest Yarn", hex: "#7cfc00" }, silver: { zone: "mountain", label: "Silver Thread", hex: "#e8e8e8" }, blue: { zone: "river", label: "River Silk", hex: "#4169e1" }, red: { zone: "cave", label: "Ember Wool", hex: "#ff4500" } };
  const ARMOR_PIECES = ["helmet", "chestplate", "gauntlets", "shield"];

  // --- Game Data ---
  let game = {
    score: 0,
    yarn: { green: 0, silver: 0, blue: 0, red: 0 },
    armor: { helmet: false, chestplate: false, gauntlets: false, shield: false },
    currentZone: "village",
    exploredZones: new Set(["village"]),
    totalYarnNeeded: 3
  };

  // --- Player ---
  let player = { x: 0, y: 0, w: 24, h: 32, speed: 3, hp: 50, maxHp: 50, dir: "down", moving: false, attackCooldown: 0, invincible: 0 };

  // --- Camera ---
  let camera = { x: 0, y: 0 };

  // --- Map & Items ---
  const MAP_W = 1600;
  const MAP_H = 1200;
  let spools = [];
  let obstacles = [];
  let interactables = [];
  let particles = [];
  let projectiles = [];

  // --- Dragon Boss ---
  let dragon = { x: 300, y: 150, w: 80, h: 60, hp: 200, maxHp: 200, phase: 0, dir: -1, attackTimer: 0, hitFlash: 0, wingAngle: 0 };

  // --- Input ---
  const keys = {};

  // --- Audio Context ---
  let audioCtx = null;

  function initAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  function playTone(freq, duration, type = "square", vol = 0.1) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  function sfxCollect() { playTone(880, 0.15); setTimeout(() => playTone(1100, 0.1), 80); }
  function sfxKnit() { playTone(440, 0.2, "sine"); setTimeout(() => playTone(660, 0.2, "sine"), 150); setTimeout(() => playTone(880, 0.3, "sine"), 300); }
  function sfxHit() { playTone(200, 0.1, "sawtooth", 0.15); }
  function sfxAttack() { playTone(300, 0.08, "square", 0.08); }
  function sfxDragonHit() { playTone(150, 0.2, "sawtooth", 0.15); }
  function sfxVictory() { [440,550,660,880].forEach((f,i) => setTimeout(() => playTone(f, 0.3, "sine", 0.12), i*150)); }
  function sfxDeath() { [400,300,200,100].forEach((f,i) => setTimeout(() => playTone(f, 0.4, "sawtooth", 0.1), i*200)); }

  // --- Resize Handler ---
  function resize() {
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  // --- Input Handlers ---
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code)) e.preventDefault();
    if (gameState === STATE.ATTRACT && (e.code === "Enter" || e.code === "Space")) startGame();
    if ((e.code === "KeyP" || e.code === "Escape") && (gameState === STATE.EXPLORE || gameState === STATE.BOSS)) togglePause();
    if (gameState === STATE.EXPLORE && e.code === "KeyE") tryInteract();
    if (gameState === STATE.KNIT && e.code === "Escape") closeKnitStation();
    if (gameState === STATE.BOSS && e.code === "Space" && dragon.hp > 0) playerAttack();
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });

  // --- Button Handlers ---
  document.getElementById("btn-start").addEventListener("click", startGame);
  document.getElementById("btn-resume").addEventListener("click", () => togglePause());
  document.getElementById("btn-restart").addEventListener("click", resetGame);
  document.getElementById("btn-close-knit").addEventListener("click", closeKnitStation);
  document.getElementById("btn-retry").addEventListener("click", startBossFight);
  document.getElementById("btn-title").addEventListener("click", () => { gameState = STATE.ATTRACT; showAttract(); });
  document.getElementById("btn-play-again").addEventListener("click", resetGame);
  document.getElementById("btn-victory-title").addEventListener("click", () => { gameState = STATE.ATTRACT; showAttract(); });

  // Knit buttons
  document.querySelectorAll(".knit-btn").forEach(btn => {
    btn.addEventListener("click", () => { const piece = btn.dataset.piece; craftArmor(piece); });
  });

  // --- Show/Hide Overlays ---
  function showAttract() {
    attractOverlay.classList.remove("hidden");
    hud.classList.add("hidden");
  }
  function showHUD() {
    attractOverlay.classList.add("hidden");
    hud.classList.remove("hidden");
    updateHUD();
  }
  function hideAllOverlays() {
    [knitOverlay, dragonOverlay, pauseOverlay, endOverlay, victoryOverlay, zoneOverlay].forEach(o => o.classList.add("hidden"));
  }

  // --- Start Game ---
  function startGame() {
    initAudio();
    resetGameState();
    gameState = STATE.EXPLORE;
    showHUD();
    hideAllOverlays();
    transitionToZone("village");
  }

  function resetGameState() {
    game.score = 0;
    game.yarn = { green: 0, silver: 0, blue: 0, red: 0 };
    game.armor = { helmet: false, chestplate: false, gauntlets: false, shield: false };
    game.currentZone = "village";
    game.exploredZones = new Set(["village"]);
    player.hp = 50; player.maxHp = 50; player.x = MAP_W / 2; player.y = MAP_H / 2 + 100;
    dragon = { x: 300, y: 150, w: 80, h: 60, hp: 200, maxHp: 200, phase: 0, dir: -1, attackTimer: 0, hitFlash: 0, wingAngle: 0 };
    particles = [];
    projectiles = [];
  }

  function resetGame() {
    hideAllOverlays();
    startGame();
  }

  // --- Zone Transition ---
  function transitionToZone(zoneId) {
    gameState = STATE.ZONE_TRANSITION;
    const zoneName = ZONES[zoneId].name;
    document.getElementById("zone-name").textContent = zoneName;
    zoneOverlay.classList.remove("hidden");
    setTimeout(() => {
      game.currentZone = zoneId;
      generateZone(zoneId);
      zoneOverlay.classList.add("hidden");
      if (zoneId === "dragon_lair") {
        startBossFight();
      } else {
        gameState = STATE.EXPLORE;
        updateHUD();
      }
    }, 1500);
  }

  // --- Generate Zone Content ---
  function generateZone(zoneId) {
    spools = [];
    obstacles = [];
    interactables = [];

    if (zoneId === "village") {
      player.x = MAP_W / 2;
      player.y = MAP_H / 2 + 100;
      // Loom in center
      interactables.push({ type: "loom", x: MAP_W / 2 - 30, y: MAP_H / 2 - 40, w: 60, h: 80 });
      // Some decorative obstacles
      for (let i = 0; i < 8; i++) {
        obstacles.push({ x: 100 + Math.random() * (MAP_W - 200), y: 100 + Math.random() * (MAP_H - 200), w: 30 + Math.random() * 40, h: 30 + Math.random() * 40, type: "building" });
      }
    } else if (zoneId === "dragon_lair") {
      player.x = MAP_W / 2;
      player.y = MAP_H - 150;
      dragon.x = 300 + Math.random() * 400;
      dragon.y = 80 + Math.random() * 100;
    } else {
      // Resource zones
      const yarnType = Object.keys(YARN_COLORS).find(k => YARN_COLORS[k].zone === zoneId);
      if (yarnType) {
        for (let i = 0; i < 6; i++) {
          spools.push({
            type: yarnType,
            x: 80 + Math.random() * (MAP_W - 160),
            y: 80 + Math.random() * (MAP_H - 160),
            w: 16, h: 16, collected: false
          });
        }
      }
      // Some obstacles for terrain feel
      for (let i = 0; i < 5; i++) {
        obstacles.push({ x: Math.random() * MAP_W, y: Math.random() * MAP_H, w: 40 + Math.random() * 60, h: 40 + Math.random() * 60, type: zoneId === "forest" ? "tree" : zoneId === "mountain" ? "rock" : zoneId === "river" ? "waterfall" : "ember" });
      }
    }
  }

  // --- Interaction ---
  function tryInteract() {
    if (gameState !== STATE.EXPLORE) return;
    for (const obj of interactables) {
      if (rectsOverlap(player, obj)) {
        if (obj.type === "loom") {
          openKnitStation();
          return;
        }
      }
    }
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // --- Knit Station ---
  function openKnitStation() {
    gameState = STATE.KNIT;
    knitOverlay.classList.remove("hidden");
    updateKnitButtons();
  }

  function closeKnitStation() {
    knitOverlay.classList.add("hidden");
    gameState = STATE.EXPLORE;
    // Reset player to village center if they were in another zone
    if (game.currentZone !== "village") {
      transitionToZone("village");
    }
  }

  function updateKnitButtons() {
    document.querySelectorAll(".knit-btn").forEach(btn => {
      const piece = btn.dataset.piece;
      const yarnType = Object.keys(YARN_COLORS).find(k => YARN_COLORS[k].zone === 
        { helmet: "forest", chestplate: "mountain", gauntlets: "river", shield: "cave" }[piece]);
      const available = game.yarn[yarnType] || 0;
      const canCraft = available >= game.totalYarnNeeded && !game.armor[piece];
      btn.disabled = !canCraft;
      if (game.armor[piece]) {
        btn.classList.add("complete");
        btn.querySelector(".knit-cost").textContent = "CRAFTED";
        btn.disabled = true;
      } else {
        btn.classList.remove("complete");
        btn.querySelector(".knit-cost").textContent = `${game.totalYarnNeeded} ${YARN_COLORS[yarnType].label}`;
      }
    });
  }

  function craftArmor(piece) {
    const yarnMap = { helmet: "green", chestplate: "silver", gauntlets: "blue", shield: "red" };
    const yarnType = yarnMap[piece];
    if (game.yarn[yarnType] >= game.totalYarnNeeded && !game.armor[piece]) {
      game.yarn[yarnType] -= game.totalYarnNeeded;
      game.armor[piece] = true;
      game.score += 500;
      sfxKnit();
      updateKnitButtons();
      updateHUD();
      // Check if all armor complete
      if (ARMOR_PIECES.every(p => game.armor[p])) {
        setTimeout(() => {
          closeKnitStation();
          transitionToZone("dragon_lair");
        }, 800);
      }
    }
  }

  // --- Player Attack (Boss Fight) ---
  function playerAttack() {
    if (player.attackCooldown > 0 || dragon.hp <= 0) return;
    sfxAttack();
    player.attackCooldown = 20;
    // Sword swing projectile
    const dx = dragon.x + dragon.w / 2 - (player.x + player.w / 2);
    const dy = dragon.y + dragon.h / 2 - (player.y + player.h / 2);
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    projectiles.push({
      x: player.x + player.w / 2, y: player.y + player.h / 2,
      vx: (dx / dist) * 8, vy: (dy / dist) * 8,
      life: 30, damage: game.armor.chestplate ? 15 : game.armor.gauntlets ? 12 : 10
    });
  }

  // --- Start Boss Fight ---
  function startBossFight() {
    gameState = STATE.BOSS;
    dragonOverlay.classList.remove("hidden");
    hideAllOverlays();
    hud.classList.add("hidden");
    updateBossHUD();
  }

  // --- Pause ---
  function togglePause() {
    if (gameState === STATE.EXPLORE || gameState === STATE.BOSS) {
      gameState = STATE.PAUSED;
      pauseOverlay.classList.remove("hidden");
    } else if (gameState === STATE.PAUSED) {
      gameState = gameState === STATE.BOSS ? STATE.BOSS : STATE.EXPLORE;
      pauseOverlay.classList.add("hidden");
    }
  }

  // --- Update HUD ---
  function updateHUD() {
    document.getElementById("hud-hp-fill").style.width = (player.hp / player.maxHp * 100) + "%";
    document.getElementById("hud-hp-text").textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    document.getElementById("hud-score").textContent = String(game.score).padStart(6, "0");
    document.getElementById("hud-area").textContent = ZONES[game.currentZone].name;

    // Yarn counts
    for (const color of ["green", "silver", "blue", "red"]) {
      document.getElementById(`yarn-${color}`).textContent = game.yarn[color];
    }

    // Armor status
    ARMOR_PIECES.forEach(piece => {
      const el = document.getElementById(`armor-${piece}`);
      const fill = document.getElementById(`armor-${piece}-fill`);
      if (game.armor[piece]) {
        el.classList.add("complete");
        fill.style.width = "100%";
      } else {
        el.classList.remove("complete");
        fill.style.width = "0%";
      }
    });

    // Interact prompt
    const nearInteractable = interactables.some(obj => rectsOverlap(player, obj));
    document.getElementById("interact-prompt").classList.toggle("hidden", !nearInteractable);
  }

  function updateBossHUD() {
    document.getElementById("boss-hp-fill").style.width = (dragon.hp / dragon.maxHp * 100) + "%";
    document.getElementById("boss-hp-text").textContent = `${Math.ceil(dragon.hp)} / ${dragon.maxHp}`;
  }

  // --- Particles ---
  function spawnParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x, y, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4 - 2,
        life: 30 + Math.random() * 20, color, size: 2 + Math.random() * 3
      });
    }
  }

  // --- Drawing Helpers ---
  function drawPixelRect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawPlayer(px, py) {
    const p = player;
    // Body (tunic)
    const bodyColor = game.armor.chestplate ? "#c8a96e" : "#8b7355";
    drawPixelRect(px + 4, py + 8, 16, 16, bodyColor);
    // Head
    drawPixelRect(px + 6, py, 12, 10, "#deb887");
    // Helmet if crafted
    if (game.armor.helmet) {
      drawPixelRect(px + 4, py - 2, 16, 6, "#a0a0a0");
      drawPixelRect(px + 10, py - 4, 4, 3, "#c8a96e"); // plume
    }
    // Eyes
    const eyeY = py + 4;
    if (p.dir === "down" || p.dir === "left" || p.dir === "right") {
      drawPixelRect(px + 8, eyeY, 2, 2, "#1a0e08");
      drawPixelRect(px + 14, eyeY, 2, 2, "#1a0e08");
    }
    // Legs
    const legColor = "#5a4a30";
    drawPixelRect(px + 6, py + 24, 5, 8, legColor);
    drawPixelRect(px + 13, py + 24, 5, 8, legColor);
    // Gauntlets
    if (game.armor.gauntlets) {
      drawPixelRect(px + 1, py + 10, 5, 8, "#6a8caf");
      drawPixelRect(px + 18, py + 10, 5, 8, "#6a8caf");
    }
    // Shield
    if (game.armor.shield) {
      drawPixelRect(px - 4, py + 12, 6, 10, "#dc3545");
      drawPixelRect(px - 3, py + 14, 4, 6, "#c8a96e");
    }
    // Sword (if attacking)
    if (p.attackCooldown > 10) {
      const swordDir = Math.atan2(dragon.y - p.y, dragon.x - p.x);
      ctx.save();
      ctx.translate(px + 12, py + 14);
      ctx.rotate(swordDir);
      drawPixelRect(0, -1, 20, 3, "#e8e8e8");
      drawPixelRect(-2, -2, 4, 5, "#8b6914");
      ctx.restore();
    }
    // Invincibility flash
    if (p.invincible > 0 && Math.floor(p.invincible / 3) % 2) {
      ctx.globalAlpha = 0.5;
      drawPixelRect(px, py, p.w, p.h, "#fff");
      ctx.globalAlpha = 1;
    }
  }

  function drawSpool(spool) {
    const yc = YARN_COLORS[spool.type];
    // Yarn ball
    ctx.beginPath();
    ctx.arc(spool.x + spool.w / 2, spool.y + spool.h / 2, 8, 0, Math.PI * 2);
    ctx.fillStyle = yc.hex;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = 1;
    ctx.stroke();
    // Glow
    ctx.shadowBlur = 8;
    ctx.shadowColor = yc.hex;
    ctx.beginPath();
    ctx.arc(spool.x + spool.w / 2, spool.y + spool.h / 2, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawLoom(obj) {
    // Wooden frame
    drawPixelRect(obj.x, obj.y, obj.w, obj.h, "#6b4226");
    drawPixelRect(obj.x + 4, obj.y + 4, obj.w - 8, obj.h - 8, "#8b6914");
    // Thread lines
    for (let i = 0; i < 5; i++) {
      const colors = ["#7cfc00", "#e8e8e8", "#4169e1", "#ff4500", "#c8a96e"];
      ctx.strokeStyle = colors[i];
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(obj.x + 10, obj.y + 10 + i * 12);
      ctx.lineTo(obj.x + obj.w - 10, obj.y + 10 + i * 12);
      ctx.stroke();
    }
    // Label
    ctx.fillStyle = "#f5deb3";
    ctx.font = "10px MedievalSharp";
    ctx.textAlign = "center";
    ctx.fillText("LOOM", obj.x + obj.w / 2, obj.y - 4);
  }

  function drawZone(zoneId) {
    const zone = ZONES[zoneId];
    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height / dpr);
    grad.addColorStop(0, zone.color2);
    grad.addColorStop(1, zone.color1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);

    // Ground texture dots
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let i = 0; i < 100; i++) {
      const gx = ((i * 137 + zoneId.charCodeAt(0) * 31) % MAP_W);
      const gy = ((i * 251 + zoneId.charCodeAt(0) * 47) % MAP_H);
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Paths between zones (shown as lines on map)
    ctx.strokeStyle = zone.pathColor + "44";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    for (const connId of zone.connections) {
      if (connId === "village") {
        ctx.beginPath();
        ctx.moveTo(MAP_W / 2, MAP_H / 2);
        const cx = { forest: 300, mountain: 1300, river: 250, cave: 1350, dragon_lair: 800 }[connId] || 800;
        const cy = { forest: 200, mountain: 200, river: 1000, cave: 1000, dragon_lair: 600 }[connId] || 400;
        ctx.lineTo(cx, cy);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    // Obstacles
    for (const obs of obstacles) {
      if (obs.type === "building") {
        drawPixelRect(obs.x, obs.y, obs.w, obs.h, "#5a4a30");
        drawPixelRect(obs.x + 2, obs.y + 2, obs.w - 4, obs.h - 4, "#6b5c42");
        // Windows
        drawPixelRect(obs.x + 6, obs.y + 8, 6, 6, "#ffd70044");
        drawPixelRect(obs.x + obs.w - 12, obs.y + 8, 6, 6, "#ffd70044");
      } else if (obs.type === "tree") {
        drawPixelRect(obs.x + obs.w / 2 - 3, obs.y + obs.h / 2, 6, obs.h / 2, "#5a3a1a");
        ctx.beginPath();
        ctx.arc(obs.x + obs.w / 2, obs.y + obs.h / 4, obs.w / 2.5, 0, Math.PI * 2);
        ctx.fillStyle = "#2a5a2a";
        ctx.fill();
      } else if (obs.type === "rock") {
        ctx.beginPath();
        ctx.arc(obs.x + obs.w / 2, obs.y + obs.h / 2, obs.w / 2.5, 0, Math.PI * 2);
        ctx.fillStyle = "#707070";
        ctx.fill();
      } else if (obs.type === "waterfall") {
        drawPixelRect(obs.x, obs.y, obs.w, obs.h, "#2a4a6a");
        // Flow lines
        ctx.strokeStyle = "rgba(100,180,255,0.3)";
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(obs.x + 5 + i * 12, obs.y);
          ctx.lineTo(obs.x + 5 + i * 12, obs.y + obs.h);
          ctx.stroke();
        }
      } else if (obs.type === "ember") {
        drawPixelRect(obs.x, obs.y, obs.w, obs.h, "#3a1a0a");
        // Ember glow
        ctx.fillStyle = "rgba(255,69,0,0.15)";
        ctx.beginPath();
        ctx.arc(obs.x + obs.w / 2, obs.y + obs.h / 2, obs.w / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Interactables
    for (const obj of interactables) {
      if (obj.type === "loom") drawLoom(obj);
    }

    // Zone markers on map
    ctx.fillStyle = "rgba(200,169,110,0.15)";
    ctx.font = "14px MedievalSharp";
    ctx.textAlign = "center";
    for (const [id, z] of Object.entries(ZONES)) {
      const mx = { village: MAP_W/2, forest: 300, mountain: 1300, river: 250, cave: 1350, dragon_lair: 800 }[id];
      const my = { village: MAP_H/2, forest: 200, mountain: 200, river: 1000, cave: 1000, dragon_lair: 600 }[id];
      if (mx && my) {
        ctx.beginPath();
        ctx.arc(mx, my, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = z.color1;
        ctx.beginPath();
        ctx.arc(mx, my, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f5deb3";
        ctx.fillText(z.name.split(" ")[0], mx, my + 4);
      }
    }

    // Spools
    for (const sp of spools) {
      if (!sp.collected) drawSpool(sp);
    }

    // Player
    drawPlayer(player.x - camera.x, player.y - camera.y);

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = p.life / 50;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - camera.x, p.y - camera.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Projectiles (boss fight)
    for (const proj of projectiles) {
      ctx.fillStyle = "#e8e8e8";
      ctx.beginPath();
      ctx.arc(proj.x - camera.x, proj.y - camera.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 6;
      ctx.shadowColor = "#fff";
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Dragon (boss fight)
    if (gameState === STATE.BOSS) drawDragon();

    // Zone transition arrows
    if (gameState === STATE.EXPLORE && game.currentZone !== "village") {
      const backX = MAP_W / 2 - camera.x;
      const backY = MAP_H - 60 - camera.y;
      ctx.fillStyle = "rgba(200,169,110,0.6)";
      ctx.font = "12px MedievalSharp";
      ctx.textAlign = "center";
      ctx.fillText("Press E to return to village", backX, backY);
      // Arrow
      ctx.fillStyle = "#c8a96e";
      ctx.beginPath();
      ctx.moveTo(backX, backY + 4);
      ctx.lineTo(backX - 8, backY + 14);
      ctx.lineTo(backX + 8, backY + 14);
      ctx.fill();
    }
  }

  function drawDragon() {
    const dc = document.getElementById("dragon-canvas");
    const dctx = dc.getContext("2d");
    const w = dc.width;
    const h = dc.height;
    dctx.clearRect(0, 0, w, h);

    // Background - dark cave
    const bgGrad = dctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, "#1a0808");
    bgGrad.addColorStop(1, "#0a0404");
    dctx.fillStyle = bgGrad;
    dctx.fillRect(0, 0, w, h);

    // Floor
    dctx.fillStyle = "#2a1510";
    dctx.fillRect(0, h - 60, w, 60);

    // Dragon body
    const dx = dragon.x;
    const dy = dragon.y;
    const flash = dragon.hitFlash > 0;

    // Wings
    dragon.wingAngle += 0.05;
    const wingY = Math.sin(dragon.wingAngle) * 15;
    dctx.fillStyle = flash ? "#ff4444" : "#8b2500";
    // Left wing
    dctx.beginPath();
    dctx.moveTo(dx, dy + 10);
    dctx.quadraticCurveTo(dx - 60, dy - 30 + wingY, dx - 80, dy + 20);
    dctx.lineTo(dx - 10, dy + 20);
    dctx.fill();
    // Right wing
    dctx.beginPath();
    dctx.moveTo(dx + dragon.w, dy + 10);
    dctx.quadraticCurveTo(dx + dragon.w + 60, dy - 30 + wingY, dx + dragon.w + 80, dy + 20);
    dctx.lineTo(dx + dragon.w + 10, dy + 20);
    dctx.fill();

    // Body
    dctx.fillStyle = flash ? "#ff6644" : "#a03000";
    dctx.beginPath();
    dctx.ellipse(dx + dragon.w / 2, dy + dragon.h / 2 + 10, dragon.w / 2, dragon.h / 2, 0, 0, Math.PI * 2);
    dctx.fill();

    // Head
    dctx.fillStyle = flash ? "#ff4444" : "#8b2500";
    dctx.beginPath();
    dctx.ellipse(dx + dragon.w / 2 + dragon.dir * 30, dy + 15, 20, 15, 0, 0, Math.PI * 2);
    dctx.fill();

    // Eyes
    dctx.fillStyle = "#ffdd00";
    dctx.beginPath();
    dctx.arc(dx + dragon.w / 2 + dragon.dir * 36, dy + 12, 4, 0, Math.PI * 2);
    dctx.fill();
    dctx.fillStyle = "#000";
    dctx.beginPath();
    dctx.arc(dx + dragon.w / 2 + dragon.dir * 37, dy + 12, 2, 0, Math.PI * 2);
    dctx.fill();

    // Mouth (breathing fire sometimes)
    if (dragon.attackTimer > 0) {
      dctx.fillStyle = "#ff4500";
      dctx.beginPath();
      dctx.moveTo(dx + dragon.w / 2 + dragon.dir * 48, dy + 18);
      dctx.lineTo(dx + dragon.w / 2 + dragon.dir * 90, dy + 25 + Math.random() * 10);
      dctx.lineTo(dx + dragon.w / 2 + dragon.dir * 48, dy + 28);
      dctx.fill();
    }

    // Scales detail
    dctx.fillStyle = flash ? "#ff8866" : "#6b1a00";
    for (let i = 0; i < 5; i++) {
      dctx.beginPath();
      dctx.arc(dx + 15 + i * 12, dy + 30 + Math.sin(i) * 8, 4, 0, Math.PI * 2);
      dctx.fill();
    }

    // Player character (small, at bottom)
    const px = w / 2 - 12;
    const py = h - 90;
    drawPlayerOnCtx(dctx, px, py, game.armor);

    // Attack projectiles from player
    for (const proj of projectiles) {
      dctx.fillStyle = "#e8e8e8";
      dctx.beginPath();
      dctx.arc(proj.x, proj.y, 4, 0, Math.PI * 2);
      dctx.fill();
    }

    // Dragon particles
    for (const p of particles) {
      dctx.globalAlpha = p.life / 50;
      dctx.fillStyle = p.color;
      dctx.fillRect(p.x, p.y, p.size, p.size);
    }
    dctx.globalAlpha = 1;
  }

  function drawPlayerOnCtx(dctx, px, py, armor) {
    // Body
    dctx.fillStyle = armor.chestplate ? "#c8a96e" : "#8b7355";
    dctx.fillRect(px + 4, py + 8, 16, 16);
    // Head
    dctx.fillStyle = "#deb887";
    dctx.fillRect(px + 6, py, 12, 10);
    if (armor.helmet) {
      dctx.fillStyle = "#a0a0a0";
      dctx.fillRect(px + 4, py - 2, 16, 6);
      dctx.fillStyle = "#c8a96e";
      dctx.fillRect(px + 10, py - 4, 4, 3);
    }
    // Eyes
    dctx.fillStyle = "#1a0e08";
    dctx.fillRect(px + 8, py + 4, 2, 2);
    dctx.fillRect(px + 14, py + 4, 2, 2);
    // Legs
    dctx.fillStyle = "#5a4a30";
    dctx.fillRect(px + 6, py + 24, 5, 8);
    dctx.fillRect(px + 13, py + 24, 5, 8);
    if (armor.gauntlets) {
      dctx.fillStyle = "#6a8caf";
      dctx.fillRect(px + 1, py + 10, 5, 8);
      dctx.fillRect(px + 18, py + 10, 5, 8);
    }
    if (armor.shield) {
      dctx.fillStyle = "#dc3545";
      dctx.fillRect(px - 4, py + 12, 6, 10);
      dctx.fillStyle = "#c8a96e";
      dctx.fillRect(px - 3, py + 14, 4, 6);
    }
  }

  // --- Attract Screen Animation ---
  let attractTime = 0;
  function drawAttractKnight() {
    const w = attractKnightCanvas.width;
    const h = attractKnightCanvas.height;
    attractCtx.clearRect(0, 0, w, h);

    // Background circle glow
    const grad = attractCtx.createRadialGradient(w/2, h/2, 20, w/2, h/2, 90);
    grad.addColorStop(0, "rgba(200,169,110,0.15)");
    grad.addColorStop(1, "transparent");
    attractCtx.fillStyle = grad;
    attractCtx.fillRect(0, 0, w, h);

    // Animated knight silhouette
    const bobY = Math.sin(attractTime * 2) * 3;
    const swordSwing = Math.sin(attractTime * 1.5) * 0.3;

    attractCtx.save();
    attractCtx.translate(w / 2, h / 2 + bobY);

    // Body
    attractCtx.fillStyle = "#c8a96e";
    attractCtx.fillRect(-10, -5, 20, 30);
    // Head
    attractCtx.fillStyle = "#deb887";
    attractCtx.fillRect(-7, -22, 14, 18);
    // Helmet
    attractCtx.fillStyle = "#a0a0a0";
    attractCtx.fillRect(-9, -26, 18, 8);
    attractCtx.fillStyle = "#c8a96e";
    attractCtx.fillRect(-2, -30, 4, 6);
    // Eyes
    attractCtx.fillStyle = "#ffdd00";
    attractCtx.fillRect(-4, -15, 3, 3);
    attractCtx.fillRect(2, -15, 3, 3);
    // Legs
    attractCtx.fillStyle = "#5a4a30";
    attractCtx.fillRect(-7, 25, 6, 18);
    attractCtx.fillRect(1, 25, 6, 18);
    // Sword
    attractCtx.save();
    attractCtx.translate(12, 5);
    attractCtx.rotate(swordSwing - 0.5);
    attractCtx.fillStyle = "#e8e8e8";
    attractCtx.fillRect(0, -2, 35, 4);
    attractCtx.fillStyle = "#8b6914";
    attractCtx.fillRect(-4, -4, 8, 8);
    attractCtx.restore();

    // Shield
    attractCtx.fillStyle = "#dc3545";
    attractCtx.fillRect(-20, 0, 12, 16);
    attractCtx.fillStyle = "#c8a96e";
    attractCtx.fillRect(-18, 3, 8, 10);

    attractCtx.restore();

    // Floating sparkles
    attractCtx.fillStyle = "rgba(200,169,110,0.4)";
    for (let i = 0; i < 6; i++) {
      const angle = attractTime * 0.5 + i * Math.PI / 3;
      const r = 60 + Math.sin(attractTime + i) * 10;
      const sx = w / 2 + Math.cos(angle) * r;
      const sy = h / 2 + Math.sin(angle) * r;
      attractCtx.beginPath();
      attractCtx.arc(sx, sy, 2, 0, Math.PI * 2);
      attractCtx.fill();
    }
  }

  // --- Zone Arrow Markers (clickable area return to village) ---
  canvas.addEventListener("click", (e) => {
    if (gameState !== STATE.EXPLORE || game.currentZone === "village") return;
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / dpr / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / dpr / rect.height);
    // Check if near bottom center (return to village)
    if (my > canvas.height / dpr - 80 && Math.abs(mx - canvas.width / dpr / 2) < 100) {
      transitionToZone("village");
    }
  });

  // --- Main Game Loop ---
  let lastTime = 0;
  function gameLoop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 16.67, 3);
    lastTime = timestamp;

    if (gameState === STATE.ATTRACT) {
      attractTime += 0.016;
      drawAttractKnight();
      requestAnimationFrame(gameLoop);
      return;
    }

    if (gameState === STATE.PAUSED) {
      requestAnimationFrame(gameLoop);
      return;
    }

    // Update
    update(dt);

    // Render
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);

    if (gameState === STATE.BOSS) {
      drawDragon();
    } else {
      drawZone(game.currentZone);
    }

    requestAnimationFrame(gameLoop);
  }

  function update(dt) {
    if (gameState !== STATE.EXPLORE && gameState !== STATE.BOSS) return;

    // Player movement
    player.moving = false;
    let dx = 0, dy = 0;
    if (keys["ArrowLeft"] || keys["KeyA"]) { dx -= 1; player.dir = "left"; }
    if (keys["ArrowRight"] || keys["KeyD"]) { dx += 1; player.dir = "right"; }
    if (keys["ArrowUp"] || keys["KeyW"]) { dy -= 1; player.dir = "up"; }
    if (keys["ArrowDown"] || keys["KeyS"]) { dy += 1; player.dir = "down"; }

    if (dx !== 0 || dy !== 0) {
      const len = Math.sqrt(dx * dx + dy * dy);
      dx /= len; dy /= len;
      player.moving = true;
      const nx = player.x + dx * player.speed * dt;
      const ny = player.y + dy * player.speed * dt;

      // Collision with obstacles
      let blocked = false;
      for (const obs of obstacles) {
        if (nx < obs.x + obs.w && nx + player.w > obs.x && ny < obs.y + obs.h && ny + player.h > obs.y) {
          blocked = true;
          break;
        }
      }

      // Map bounds
      if (nx < 0 || nx + player.w > MAP_W || ny < 0 || ny + player.h > MAP_H) blocked = true;

      if (!blocked) {
        player.x = nx;
        player.y = ny;
      }
    }

    // Zone transitions (walk to zone edges)
    const zoneTransitions = {
      forest: { x: 0, target: "village", dir: "right" },
      mountain: { x: MAP_W - player.w, target: "village", dir: "left" },
      river: { y: 0, target: "village", dir: "down" },
      cave: { y: MAP_H - player.h, target: "village", dir: "up" }
    };

    const trans = zoneTransitions[game.currentZone];
    if (trans) {
      let transitioning = false;
      if (trans.x !== undefined && ((trans.dir === "right" && player.x <= trans.x) || (trans.dir === "left" && player.x >= trans.x))) {
        transitionToZone("village");
        transitioning = true;
      }
      if (trans.y !== undefined && ((trans.dir === "down" && player.y <= trans.y) || (trans.dir === "up" && player.y >= trans.y))) {
        transitionToZone("village");
        transitioning = true;
      }
    }

    // Collect spools
    for (const sp of spools) {
      if (!sp.collected && rectsOverlap(player, { x: sp.x - 4, y: sp.y - 4, w: sp.w + 8, h: sp.h + 8 })) {
        sp.collected = true;
        game.yarn[sp.type]++;
        game.score += 50;
        sfxCollect();
        spawnParticles(sp.x + sp.w / 2, sp.y + sp.h / 2, YARN_COLORS[sp.type].hex, 12);
        updateHUD();
      }
    }

    // Attack cooldown
    if (player.attackCooldown > 0) player.attackCooldown -= dt;
    if (player.invincible > 0) player.invincible -= dt;

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const proj = projectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.life -= dt;

      if (gameState === STATE.BOSS && dragon.hp > 0) {
        // Check hit on dragon
        if (proj.x > dragon.x && proj.x < dragon.x + dragon.w && proj.y > dragon.y && proj.y < dragon.y + dragon.h) {
          dragon.hp -= proj.damage;
          dragon.hitFlash = 10;
          sfxDragonHit();
          spawnParticles(proj.x, proj.y, "#ff4500", 6);
          projectiles.splice(i, 1);
          updateBossHUD();

          if (dragon.hp <= 0) {
            dragon.hp = 0;
            sfxVictory();
            game.score += 2000;
            setTimeout(() => {
              dragonOverlay.classList.add("hidden");
              hideAllOverlays();
              gameState = STATE.VICTORY;
              document.getElementById("victory-score").textContent = game.score;
              victoryOverlay.classList.remove("hidden");
            }, 1000);
          }
          continue;
        }
      }

      if (proj.life <= 0) projectiles.splice(i, 1);
    }

    // Dragon AI
    if (gameState === STATE.BOSS && dragon.hp > 0) {
      dragon.attackTimer -= dt;
      if (dragon.hitFlash > 0) dragon.hitFlash -= dt;

      // Move toward player slowly
      const ddx = (player.x + player.w / 2) - (dragon.x + dragon.w / 2);
      const ddy = (player.y + player.h / 2) - (dragon.y + dragon.h / 2);
      const dist = Math.sqrt(ddx * ddx + ddy * ddy) || 1;

      if (dist > 100) {
        dragon.x += (ddx / dist) * 0.8 * dt;
        dragon.y += (ddy / dist) * 0.5 * dt;
      }
      dragon.dir = ddx > 0 ? 1 : -1;

      // Dragon attacks
      if (dragon.attackTimer <= 0) {
        dragon.attackTimer = 60 + Math.random() * 60;
        // Fire breath - create projectile toward player
        const fdx = (player.x + player.w / 2) - (dragon.x + dragon.w / 2);
        const fdy = (player.y + player.h / 2) - (dragon.y + dragon.h / 2);
        const fdist = Math.sqrt(fdx * fdx + fdy * fdy) || 1;
        projectiles.push({
          x: dragon.x + dragon.w / 2, y: dragon.y + dragon.h / 2,
          vx: (fdx / fdist) * 4, vy: (fdy / fdist) * 4,
          life: 60, damage: game.armor.shield ? 8 : 15, isDragon: true
        });
      }

      // Check dragon projectiles hitting player
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const proj = projectiles[i];
        if (!proj.isDragon) continue;
        if (Math.abs(proj.x - (player.x + player.w / 2)) < 16 && Math.abs(proj.y - (player.y + player.h / 2)) < 20) {
          if (player.invincible <= 0) {
            const dmg = game.armor.shield ? 8 : 15;
            player.hp -= dmg;
            player.invincible = 30;
            sfxHit();
            spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#dc3545", 8);
          }
          projectiles.splice(i, 1);

          if (player.hp <= 0) {
            player.hp = 0;
            sfxDeath();
            setTimeout(() => {
              dragonOverlay.classList.add("hidden");
              hideAllOverlays();
              gameState = STATE.GAMEOVER;
              document.getElementById("end-title").textContent = "DEFEATED";
              document.getElementById("end-sub").textContent = "The dragon\'s flames have consumed you...";
              document.getElementById("end-score").textContent = game.score;
              const armorCount = ARMOR_PIECES.filter(p => game.armor[p]).length;
              document.getElementById("end-armor").textContent = armorCount;
              endOverlay.classList.remove("hidden");
            }, 500);
          }
        }
      }
    }

    // Camera follow player
    const cw = canvas.width / dpr;
    const ch = canvas.height / dpr;
    camera.x += (player.x + player.w / 2 - cw / 2 - camera.x) * 0.1 * dt;
    camera.y += (player.y + player.h / 2 - ch / 2 - camera.y) * 0.1 * dt;
    camera.x = Math.max(0, Math.min(MAP_W - cw, camera.x));
    camera.y = Math.max(0, Math.min(MAP_H - ch, camera.y));

    updateHUD();
  }

  // --- Init ---
  showAttract();
  requestAnimationFrame(gameLoop);
})();

