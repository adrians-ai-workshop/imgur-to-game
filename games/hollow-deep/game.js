"use strict";

// Three classic scripts share this file's top-level game state and helpers.
const $ = (selector) => document.querySelector(selector);
  const canvas = $("#game-canvas");
  const ui = {
    attract: $("#attract-screen"), hud: $("#hud"), pause: $("#pause-screen"),
    floorClear: $("#floor-screen"), death: $("#death-screen"), victory: $("#victory-screen"),
    healthFill: $("#health-fill"), staminaFill: $("#stamina-fill"), xpFill: $("#xp-fill"),
    healthText: $("#health-text"), level: $("#player-level"), gold: $("#gold"),
    score: $("#score"), potions: $("#potion-count"), relics: $("#relic-count"),
    floorNumber: $("#floor-number"), floorName: $("#floor-name"), objective: $("#objective"),
    boss: $("#boss-health"), bossFill: $("#boss-health-fill"), bossName: $("#boss-name"),
    bossTitle: $("#boss-title"), crosshair: $("#crosshair"), interact: $("#interact-prompt"),
    toasts: $("#toast-stack"), minimap: $("#minimap"), touch: $("#touch-controls"),
    damageFlash: $("#damage-flash"), goldFlash: $("#gold-flash")
  };

  const TILE = 4;
  const WALL_HEIGHT = 4.8;
  const MAX_FLOOR = 5;
  const SAVE_KEY = "hollow-deep-save-v1";
  const ROMAN = ["I", "II", "III", "IV", "V"];
  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const choose = (list) => list[(Math.random() * list.length) | 0];
  const distance2D = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

  const THEMES = [
    { name: "The Drowned Gate", wall: "#647276", floor: "#39464a", mortar: "#202a2d", fog: 0x0b1519, ambient: 0x78939c, torch: 0x70d6cf, accent: "#70d6cf", pool: 0x28626a, boss: "Mirejaw", bossTitle: "the Drowned Warden", relic: "Tideglass Sigil", mote: "Drowned" },
    { name: "Ember Warrens", wall: "#756052", floor: "#4b3830", mortar: "#271b17", fog: 0x180d09, ambient: 0xa6785d, torch: 0xff9b51, accent: "#ff9b51", pool: 0xb53d16, boss: "Cinderhorn", bossTitle: "the Furnace Below", relic: "Emberheart Coals", mote: "Cinder" },
    { name: "The Verdant Crypt", wall: "#64705a", floor: "#394437", mortar: "#1c271b", fog: 0x0b140c, ambient: 0x829979, torch: 0xa8d878, accent: "#a8d878", pool: 0x3e6a42, boss: "Briar Matriarch", bossTitle: "Mother of the Old Roots", relic: "Thornwood Crown", mote: "Briar" },
    { name: "The Obsidian Choir", wall: "#555264", floor: "#302e3b", mortar: "#17151f", fog: 0x0d0a15, ambient: 0x8880a6, torch: 0xb69ae8, accent: "#b69ae8", pool: 0x49366f, boss: "Vox", bossTitle: "the Obsidian Cantor", relic: "Choir of Silence", mote: "Obsidian" },
    { name: "The Hollow Throne", wall: "#6c5b55", floor: "#3d3130", mortar: "#201616", fog: 0x12090a, ambient: 0xa18174, torch: 0xffc66d, accent: "#ffc66d", pool: 0x7d2730, boss: "The Hollow King", bossTitle: "Crowned in the Last Dark", relic: "The Hollow Crown", mote: "Royal" }
  ];
  THEMES[3].fog = 0x0d0a15;

  let save = { deepest: 0, best: 0, victories: 0 };
  try {
    save = Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || "{}"));
  } catch (_) { /* A fresh save is fine. */ }
  const persist = () => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) { /* Storage is optional. */ }
  };

  let renderer, scene, camera, world, viewModel, sword, lantern;
  let attractScene, attractCamera, attractRune, attractDust;
  let state = "attract";
  let floorIndex = 0;
  let theme = THEMES[0];
  let grid, gridW, gridH, rooms, startRoom, bossRoom, keyRoom, door;
  let monsters = [], projectiles = [], pickups = [], torches = [], particles = [];
  let boss = null, chest = null, keyPickup = null;
  let flowField = null, flowTimer = 0, lightTimer = 0, mapTimer = 0;
  let explored = new Set(), hasKey = false, bossActive = false, bossDefeated = false;
  let floorTime = 0, totalTime = 0, score = 0, gold = 0, relics = 0;
  let floorSnapshot = null, shake = 0, interactTarget = null;
  let swordSwing = 0, swordCooldown = 0, attackQueued = false, attackResolved = false;
  let interactPressed = false;
  let elapsed = 0;

  const keys = Object.create(null);
  const lightPool = [];
  const clock = { last: performance.now() };
  const player = {
    x: 0, z: 0, yaw: 0, pitch: 0, radius: 0.42,
    hp: 100, maxHp: 100, stamina: 100, maxStamina: 100,
    level: 1, xp: 0, nextXp: 55, damage: 24, potions: 2,
    speed: 4.7, blocking: false, dodge: 0, dodgeCooldown: 0, invuln: 0,
    dodgeX: 0, dodgeZ: 0, bob: 0, step: 0, kills: 0
  };

  let shared = {};
    let tmpVec = null, tmpVec2 = null;
  const textureCache = new Map();
  const materialCache = new Map();

  function makeRng(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function canvasTexture(size, painter) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    painter(c.getContext("2d"), size);
    const texture = new THREE.CanvasTexture(c);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  function stoneTextures(index) {
    if (textureCache.has(index)) return textureCache.get(index);
    const t = THEMES[index];
    const random = makeRng(7103 + index * 977);
    const wall = canvasTexture(256, (ctx, s) => {
      ctx.fillStyle = t.mortar; ctx.fillRect(0, 0, s, s);
      const rows = 8, bh = s / rows;
      for (let row = 0; row < rows; row++) {
        const offset = (row % 2) * 32;
        for (let x = -offset; x < s; x += 64) {
          const light = 0.82 + random() * 0.3;
          const base = new THREE.Color(t.wall);
                    const c = base.clone().multiplyScalar(light);
          ctx.fillStyle = `#${c.getHexString()}`;
          ctx.fillRect(x + 2, row * bh + 2, 60, bh - 4);
          ctx.fillStyle = "rgba(255,255,255,.055)";
          ctx.fillRect(x + 4, row * bh + 4, 56, 2);
          ctx.fillStyle = "rgba(0,0,0,.13)";
          ctx.fillRect(x + 4, (row + 1) * bh - 7, 56, 3);
          for (let n = 0; n < 16; n++) {
            ctx.fillStyle = `rgba(0,0,0,${random() * 0.1})`;
            ctx.fillRect(x + random() * 58, row * bh + random() * bh, 1 + random() * 4, 1 + random() * 3);
          }
        }
      }
      const grime = ctx.createLinearGradient(0, 0, 0, s);
      grime.addColorStop(0, "rgba(0,0,0,.05)");
      grime.addColorStop(1, "rgba(0,0,0,.42)");
      ctx.fillStyle = grime; ctx.fillRect(0, 0, s, s);
    });
    const floor = canvasTexture(256, (ctx, s) => {
      ctx.fillStyle = t.mortar; ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const base = new THREE.Color(t.floor);
                const c = base.clone().multiplyScalar(0.78 + random() * 0.35);
        ctx.fillStyle = `#${c.getHexString()}`;
        ctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
        ctx.strokeStyle = "rgba(255,255,255,.035)";
        ctx.strokeRect(x * 64 + 4, y * 64 + 4, 56, 56);
        for (let n = 0; n < 28; n++) {
          ctx.fillStyle = `rgba(0,0,0,${random() * 0.12})`;
          ctx.fillRect(x * 64 + random() * 62, y * 64 + random() * 62, 1 + random() * 4, 1 + random() * 4);
        }
      }
    });
    const result = { wall, floor };
    textureCache.set(index, result);
    return result;
  }

  function glowTexture() {
    if (textureCache.has("glow")) return textureCache.get("glow");
    const texture = canvasTexture(64, (ctx, s) => {
      const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.18, "rgba(255,236,177,.95)");
      g.addColorStop(0.48, "rgba(255,158,65,.35)");
      g.addColorStop(1, "rgba(255,110,20,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    });
    textureCache.set("glow", texture);
    return texture;
  }

  function initThree() {
      shared = {
        sphere: new THREE.SphereGeometry(1, 12, 9),
        box: new THREE.BoxGeometry(1, 1, 1),
        cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
        cone: new THREE.ConeGeometry(1, 1, 9),
        torus: new THREE.TorusGeometry(1, 0.25, 7, 16),
        octa: new THREE.OctahedronGeometry(1, 0)
      };
      tmpVec = new THREE.Vector3();
      tmpVec2 = new THREE.Vector3();
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.06, 100);
    camera.rotation.order = "YXZ";
    scene.add(camera);

    lantern = new THREE.PointLight(0xffd49a, 1.15, 12, 2);
    lantern.position.set(0.18, -0.1, 0.1);
    camera.add(lantern);

    viewModel = new THREE.Group();
    viewModel.position.set(0.48, -0.46, -0.72);
    camera.add(viewModel);
    buildSword();

    for (let i = 0; i < 7; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 17, 2);
      scene.add(light);
      lightPool.push(light);
    }
    buildAttractScene();
    window.addEventListener("resize", onResize);
  }

  function buildSword() {
    sword = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xbec7c8, metalness: 0.85, roughness: 0.25 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x4e5358, metalness: 0.8, roughness: 0.38 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x33231c, roughness: 0.9 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xb78a43, metalness: 0.75, roughness: 0.32 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.78, 0.018), steel);
    blade.position.y = 0.52;
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.65, 0.022), darkSteel);
    fuller.position.set(0, 0.52, 0.002);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 4), steel);
    tip.position.y = 0.97;
    tip.rotation.y = Math.PI / 4;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.06), goldMat);
    guard.position.y = 0.11;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.24, 8), grip);
    handle.position.y = -0.03;
    const pommel = new THREE.Mesh(shared.octa, goldMat);
    pommel.scale.setScalar(0.06); pommel.position.y = -0.18;
    sword.add(blade, fuller, tip, guard, handle, pommel);
    sword.rotation.set(-0.25, 0.1, -0.35);
    viewModel.add(sword);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshLambertMaterial({ color: 0x8f6b52 }));
    hand.scale.set(0.85, 1.15, 0.8);
    hand.position.set(0, -0.15, 0);
    viewModel.add(hand);
    viewModel.visible = false;
  }

  function buildAttractScene() {
    attractScene = new THREE.Scene();
    attractScene.background = new THREE.Color(0x07090d);
    attractScene.fog = new THREE.FogExp2(0x07090d, 0.045);
    attractCamera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 90);
    attractScene.add(new THREE.AmbientLight(0x384252, 0.48));
    const key = new THREE.PointLight(0xe0a656, 1.7, 28, 2);
    key.position.set(0, 5, 3); attractScene.add(key);
    const rim = new THREE.PointLight(0x5e78a8, 1.4, 24, 2);
    rim.position.set(-5, 3, -4); attractScene.add(rim);
    const stone = new THREE.MeshLambertMaterial({ color: 0x343840 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.MeshLambertMaterial({ color: 0x20252b }));
    floor.rotation.x = -Math.PI / 2; attractScene.add(floor);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 5.5, 9), stone);
      column.position.set(Math.cos(a) * 8.5, 2.75, Math.sin(a) * 8.5);
      attractScene.add(column);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), stone);
      cap.position.copy(column.position); cap.position.y = 5.4; attractScene.add(cap);
    }
    const arch = new THREE.Group();
    const left = new THREE.Mesh(new THREE.BoxGeometry(1, 6, 1.2), stone);
    left.position.set(-2.4, 3, 0);
    const right = left.clone(); right.position.x = 2.4;
    const top = new THREE.Mesh(new THREE.BoxGeometry(6, 1.1, 1.3), stone);
    top.position.y = 6;
    arch.add(left, right, top); attractScene.add(arch);
    attractRune = new THREE.Group();
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), new THREE.MeshStandardMaterial({ color: 0xd6a44e, emissive: 0x6d3711, emissiveIntensity: 1.1, metalness: 0.75, roughness: 0.25 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.035, 6, 48), new THREE.MeshBasicMaterial({ color: 0xd9a854 }));
    const ring2 = ring.clone(); ring2.rotation.x = Math.PI / 2;
    attractRune.add(rune, ring, ring2); attractRune.position.y = 2.7; attractScene.add(attractRune);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xe7a54c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(7, 7, 1); attractRune.add(glow);
    const positions = new Float32Array(450 * 3);
    for (let i = 0; i < 450; i++) {
      positions[i * 3] = rand(-15, 15); positions[i * 3 + 1] = rand(0.1, 8); positions[i * 3 + 2] = rand(-15, 15);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    attractDust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc5a368, size: 0.035, transparent: true, opacity: 0.65 }));
    attractScene.add(attractDust);
  }

  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    attractCamera.aspect = w / h; attractCamera.updateProjectionMatrix();
  }

  function tileToWorld(i, j) { return { x: (i - gridW / 2 + 0.5) * TILE, z: (j - gridH / 2 + 0.5) * TILE }; }
  function worldToTile(x, z) { return { i: Math.floor(x / TILE + gridW / 2), j: Math.floor(z / TILE + gridH / 2) }; }
  function inGrid(i, j) { return i >= 0 && j >= 0 && i < gridW && j < gridH; }
  function isFloor(i, j) { return inGrid(i, j) && grid[j * gridW + i] === 1; }
  function isSolidTile(i, j) {
    if (!inGrid(i, j) || grid[j * gridW + i] !== 1) return true;
    if (door && !door.open && door.i === i && door.j === j) return true;
    return false;
  }
  function isSolidWorld(x, z) { const t = worldToTile(x, z); return isSolidTile(t.i, t.j); }
  function findOpenTile(i, j, maxRadius = 5) {
    if (isFloor(i, j)) return { i, j };
    for (let radius = 1; radius <= maxRadius; radius++) {
      for (let dj = -radius; dj <= radius; dj++) for (let di = -radius; di <= radius; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== radius) continue;
        if (isFloor(i + di, j + dj)) return { i: i + di, j: j + dj };
      }
    }
    return null;
  }
  function canOccupy(x, z, r) {
    return !isSolidWorld(x - r, z - r) && !isSolidWorld(x + r, z - r) &&
      !isSolidWorld(x - r, z + r) && !isSolidWorld(x + r, z + r) &&
      !isSolidWorld(x - r, z) && !isSolidWorld(x + r, z) &&
      !isSolidWorld(x, z - r) && !isSolidWorld(x, z + r);
  }
  function moveBody(body, dx, dz, radius) {
    if (canOccupy(body.x + dx, body.z, radius)) body.x += dx;
    if (canOccupy(body.x, body.z + dz, radius)) body.z += dz;
  }
  function lineOfSight(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(d / 0.35);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (isSolidWorld(lerp(ax, bx, t), lerp(az, bz, t))) return false;
    }
    return true;
  }

  function generateDungeon(index) {
    const random = makeRng(9109 + index * 7919 + ((Math.random() * 100000) | 0));
    gridW = 35 + index * 2;
    gridH = 35 + index * 2;
    grid = new Uint8Array(gridW * gridH);
    rooms = [];
    const target = 9 + index;
    for (let attempt = 0; attempt < 700 && rooms.length < target; attempt++) {
      const w = 3 + ((random() * 5) | 0), h = 3 + ((random() * 5) | 0);
      const x = 1 + ((random() * (gridW - w - 2)) | 0);
      const y = 1 + ((random() * (gridH - h - 2)) | 0);
      const room = { x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) };
      if (rooms.some((r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) grid[j * gridW + i] = 1;
      if (rooms.length) carveCorridor(rooms[rooms.length - 1], room, random);
      rooms.push(room);
    }
    while (rooms.length < 6) return generateDungeon(index);
    startRoom = rooms[0];
    bossRoom = rooms[rooms.length - 1];
    for (let n = 0; n < 2; n++) {
      const a = rooms[1 + ((random() * (rooms.length - 3)) | 0)];
      const b = rooms[1 + ((random() * (rooms.length - 3)) | 0)];
      if (a && b && a !== b) carveCorridor(a, b, random);
    }
    const distances = bfsDistances(startRoom.cx, startRoom.cy);
    let bestDistance = -1;
    keyRoom = rooms[Math.max(1, rooms.length - 3)];
    for (let n = 1; n < rooms.length - 1; n++) {
      const d = distances[rooms[n].cy * gridW + rooms[n].cx];
      if (d > bestDistance) { bestDistance = d; keyRoom = rooms[n]; }
    }
    const candidates = [];
    for (let j = bossRoom.y - 1; j <= bossRoom.y + bossRoom.h; j++) {
      for (let i = bossRoom.x - 1; i <= bossRoom.x + bossRoom.w; i++) {
        if (!isFloor(i, j)) continue;
        const inside = i >= bossRoom.x && i < bossRoom.x + bossRoom.w && j >= bossRoom.y && j < bossRoom.y + bossRoom.h;
            if (inside) continue;
            const touchesArena = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].some(([ni, nj]) =>
              ni >= bossRoom.x && ni < bossRoom.x + bossRoom.w && nj >= bossRoom.y && nj < bossRoom.y + bossRoom.h);
            if (touchesArena && distances[j * gridW + i] >= 0) candidates.push({ i, j, d: distances[j * gridW + i] });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    const gate = candidates[0] || { i: bossRoom.cx, j: bossRoom.y - 1 };
        // Leave exactly one way into the sanctum, so the Warden Key always matters.
        for (let n = 1; n < candidates.length; n++) grid[candidates[n].j * gridW + candidates[n].i] = 0;
    door = { i: gate.i, j: gate.j, open: false, mesh: null, light: null, anim: 0 };
  }

  function carveCorridor(a, b, random) {
    let x = a.cx, y = a.cy;
    const horizontalFirst = random() < 0.5;
    const carveH = () => { while (x !== b.cx) { x += Math.sign(b.cx - x); if (inGrid(x, y)) grid[y * gridW + x] = 1; if (random() < 0.18 && inGrid(x, y + 1)) grid[(y + 1) * gridW + x] = 1; } };
    const carveV = () => { while (y !== b.cy) { y += Math.sign(b.cy - y); if (inGrid(x, y)) grid[y * gridW + x] = 1; if (random() < 0.18 && inGrid(x + 1, y)) grid[y * gridW + x + 1] = 1; } };
    if (horizontalFirst) { carveH(); carveV(); } else { carveV(); carveH(); }
  }

  function bfsDistances(si, sj) {
    const dist = new Int32Array(gridW * gridH); dist.fill(-1);
    const queue = [sj * gridW + si]; dist[queue[0]] = 0;
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head], i = current % gridW, j = (current / gridW) | 0;
      const next = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]];
      for (const [ni, nj] of next) {
        if (!isFloor(ni, nj)) continue;
        const id = nj * gridW + ni;
        if (dist[id] !== -1) continue;
        dist[id] = dist[current] + 1; queue.push(id);
      }
    }
    return dist;
  }

  function addQuad(data, corners, normal, color, uvScale = 1) {
    const order = [0, 1, 2, 0, 2, 3];
    const uvs = [[0, 0], [uvScale, 0], [uvScale, uvScale], [0, uvScale]];
    for (const n of order) {
      data.positions.push(...corners[n]);
      data.normals.push(...normal);
      data.colors.push(color[0], color[1], color[2]);
      data.uvs.push(...uvs[n]);
    }
  }

  function buildDungeonGeometry() {
    const textures = stoneTextures(floorIndex);
    const data = { positions: [], normals: [], colors: [], uvs: [] };
    const random = makeRng(4401 + floorIndex * 97);
    // The canvas textures carry the theme color; vertices only add light variation.
    const wallTint = new THREE.Color(0xffffff), floorTint = new THREE.Color(0xffffff);
    for (let j = 0; j < gridH; j++) for (let i = 0; i < gridW; i++) {
      if (!isFloor(i, j)) continue;
      const { x, z } = tileToWorld(i, j);
      const hw = TILE / 2;
      const shade = 0.82 + random() * 0.28;
      const fc = [floorTint.r * shade, floorTint.g * shade, floorTint.b * shade];
      addQuad(data, [[x - hw, 0, z - hw], [x - hw, 0, z + hw], [x + hw, 0, z + hw], [x + hw, 0, z - hw]], [0, 1, 0], fc);
      addQuad(data, [[x - hw, WALL_HEIGHT, z + hw], [x - hw, WALL_HEIGHT, z - hw], [x + hw, WALL_HEIGHT, z - hw], [x + hw, WALL_HEIGHT, z + hw]], [0, -1, 0], [fc[0] * .7, fc[1] * .7, fc[2] * .7]);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(data.normals, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(data.colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(data.uvs, 2));
    const material = new THREE.MeshLambertMaterial({ map: textures.floor, vertexColors: true, side: THREE.DoubleSide });
    const wallMaterial = new THREE.MeshLambertMaterial({ map: textures.wall, vertexColors: true, side: THREE.DoubleSide });
        world.add(new THREE.Mesh(geometry, material));

    const wallData = { positions: [], normals: [], colors: [], uvs: [] };
    for (let j = 0; j < gridH; j++) for (let i = 0; i < gridW; i++) {
      if (!isFloor(i, j)) continue;
      const { x, z } = tileToWorld(i, j); const hw = TILE / 2;
      const dirs = [
        { di: 0, dj: -1, corners: [[x - hw, 0, z - hw], [x + hw, 0, z - hw], [x + hw, WALL_HEIGHT, z - hw], [x - hw, WALL_HEIGHT, z - hw]], n: [0, 0, 1] },
        { di: 0, dj: 1, corners: [[x + hw, 0, z + hw], [x - hw, 0, z + hw], [x - hw, WALL_HEIGHT, z + hw], [x + hw, WALL_HEIGHT, z + hw]], n: [0, 0, -1] },
        { di: -1, dj: 0, corners: [[x - hw, 0, z + hw], [x - hw, 0, z - hw], [x - hw, WALL_HEIGHT, z - hw], [x - hw, WALL_HEIGHT, z + hw]], n: [1, 0, 0] },
        { di: 1, dj: 0, corners: [[x + hw, 0, z - hw], [x + hw, 0, z + hw], [x + hw, WALL_HEIGHT, z + hw], [x + hw, WALL_HEIGHT, z - hw]], n: [-1, 0, 0] }
      ];
      for (const d of dirs) {
        if (isFloor(i + d.di, j + d.dj)) continue;
        const ws = 0.75 + random() * 0.3;
        addQuad(wallData, d.corners, d.n, [wallTint.r * ws, wallTint.g * ws, wallTint.b * ws], WALL_HEIGHT / TILE);
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.Float32BufferAttribute(wallData.positions, 3));
    wg.setAttribute("normal", new THREE.Float32BufferAttribute(wallData.normals, 3));
    wg.setAttribute("color", new THREE.Float32BufferAttribute(wallData.colors, 3));
    wg.setAttribute("uv", new THREE.Float32BufferAttribute(wallData.uvs, 2));
    world.add(new THREE.Mesh(wg, wallMaterial));
  }

  function addArchitecture() {
    const random = makeRng(881 + floorIndex * 313);
    const stone = new THREE.MeshLambertMaterial({ color: new THREE.Color(theme.wall).multiplyScalar(0.82) });
    const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color(theme.floor).multiplyScalar(0.58) });
    for (const room of rooms) {
      const isBoss = room === bossRoom;
      const { x: rx, z: rz } = tileToWorld(room.cx, room.cy);
      if (room.w >= 4 && room.h >= 4) {
        const inset = 1;
        const corners = [[room.x + inset, room.y + inset], [room.x + room.w - 1 - inset, room.y + inset], [room.x + inset, room.y + room.h - 1 - inset], [room.x + room.w - 1 - inset, room.y + room.h - 1 - inset]];
        for (const [i, j] of corners) {
          if (!isFloor(i, j)) continue;
          const p = tileToWorld(i, j);
          const column = new THREE.Mesh(shared.cylinder, stone);
          column.scale.set(0.48, WALL_HEIGHT, 0.48); column.position.set(p.x, WALL_HEIGHT / 2, p.z);
          world.add(column);
          const base = new THREE.Mesh(shared.box, dark); base.scale.set(1.25, 0.35, 1.25); base.position.set(p.x, 0.17, p.z); world.add(base);
        }
      }
      if (isBoss) {
        const bannerMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(theme.accent), side: THREE.DoubleSide });
        for (const side of [-1, 1]) {
          const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 2.8), bannerMat);
          const p = tileToWorld(room.cx + side * Math.min(2, room.w >> 1), room.cy);
          banner.position.set(p.x, 2.8, p.z - (room.h * TILE) / 2 + 0.08);
          world.add(banner);
        }
      }
      if (!isBoss && room !== startRoom && random() < 0.72) {
        const pool = new THREE.Mesh(new THREE.CircleGeometry(rand(1.1, 2.1), 20), new THREE.MeshPhongMaterial({
          color: theme.pool, transparent: true, opacity: floorIndex === 1 ? 0.72 : 0.5,
          emissive: floorIndex === 1 ? theme.pool : 0x000000, emissiveIntensity: floorIndex === 1 ? 0.55 : 0,
          shininess: 80, depthWrite: false
        }));
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(rx + rand(-1, 1), 0.025, rz + rand(-1, 1));
        world.add(pool);
      }
      const rubbleCount = 2 + ((random() * 4) | 0);
      for (let n = 0; n < rubbleCount; n++) {
        const rock = new THREE.Mesh(shared.octa, dark);
        const s = rand(0.07, 0.25);
        rock.scale.set(s * rand(1, 1.8), s, s);
        rock.position.set(rx + rand(-room.w * 1.4, room.w * 1.4), s * 0.5, rz + rand(-room.h * 1.4, room.h * 1.4));
        rock.rotation.set(random() * 2, random() * 2, random() * 2);
        world.add(rock);
      }
    }
  }

  function addTorch(x, y, z, scale = 1) {
    const group = new THREE.Group();
    const bracket = new THREE.Mesh(shared.cylinder, new THREE.MeshLambertMaterial({ color: 0x332b24 }));
    bracket.scale.set(0.06, 0.55, 0.06); bracket.position.y = -0.25; group.add(bracket);
    const cup = new THREE.Mesh(shared.cylinder, new THREE.MeshLambertMaterial({ color: 0x4b3a28 }));
    cup.scale.set(0.17, 0.15, 0.17); group.add(cup);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: theme.torch, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    flame.position.y = 0.32; flame.scale.set(0.9 * scale, 1.25 * scale, 1);
    group.add(flame);
    group.position.set(x, y, z);
    world.add(group);
    torches.push({ x, y: y + 0.3, z, flame, phase: Math.random() * 10, scale });
  }

  function placeTorches() {
    const random = makeRng(612 + floorIndex * 177);
    for (const room of rooms) {
      const perimeter = [];
      for (let i = room.x; i < room.x + room.w; i++) {
        if (!isFloor(i, room.y - 1)) perimeter.push({ i, j: room.y, dx: 0, dz: -1 });
        if (!isFloor(i, room.y + room.h)) perimeter.push({ i, j: room.y + room.h - 1, dx: 0, dz: 1 });
      }
      for (let j = room.y; j < room.y + room.h; j++) {
        if (!isFloor(room.x - 1, j)) perimeter.push({ i: room.x, j, dx: -1, dz: 0 });
        if (!isFloor(room.x + room.w, j)) perimeter.push({ i: room.x + room.w - 1, j, dx: 1, dz: 0 });
      }
      const count = room === bossRoom ? Math.min(6, perimeter.length) : Math.min(2, perimeter.length);
      for (let n = 0; n < count; n++) {
        const spot = perimeter[((n + 0.5) / count * perimeter.length) | 0];
        const p = tileToWorld(spot.i, spot.j);
        addTorch(p.x + spot.dx * (TILE / 2 - 0.28), 2.5, p.z + spot.dz * (TILE / 2 - 0.28), room === bossRoom ? 1.35 : 1);
      }
    }
    let corridorCount = 0;
    for (let j = 1; j < gridH - 1; j++) for (let i = 1; i < gridW - 1; i++) {
      if (!isFloor(i, j)) continue;
      if (rooms.some((r) => i >= r.x && i < r.x + r.w && j >= r.y && j < r.y + r.h)) continue;
      if (random() > 0.11 || corridorCount > 24) continue;
      const wallDirs = [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([di, dj]) => !isFloor(i + di, j + dj));
      if (!wallDirs.length) continue;
      const [di, dj] = choose(wallDirs);
      const p = tileToWorld(i, j);
      addTorch(p.x + di * (TILE / 2 - 0.25), 2.4, p.z + dj * (TILE / 2 - 0.25));
      corridorCount++;
    }
  }

  function createDoor() {
    const p = tileToWorld(door.i, door.j);
    const group = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({ color: 0x292a2d, metalness: 0.8, roughness: 0.48 });
    const runeMat = new THREE.MeshBasicMaterial({ color: theme.torch });
    const alongX = isFloor(door.i - 1, door.j) && isFloor(door.i + 1, door.j);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(shared.box, iron); post.scale.set(0.28, WALL_HEIGHT, 0.4); post.position.set(side * 1.75, WALL_HEIGHT / 2, 0); group.add(post);
    }
    const lintel = new THREE.Mesh(shared.box, iron); lintel.scale.set(3.8, 0.35, 0.45); lintel.position.y = 3.8; group.add(lintel);
    for (let n = -3; n <= 3; n++) {
      const bar = new THREE.Mesh(shared.box, iron); bar.scale.set(0.09, 3.7, 0.09); bar.position.set(n * 0.42, 1.85, 0); group.add(bar);
    }
    const seal = new THREE.Mesh(shared.octa, runeMat); seal.scale.setScalar(0.4); seal.position.set(0, 2.2, 0); group.add(seal);
    group.position.set(p.x, 0, p.z);
    group.rotation.y = alongX ? Math.PI / 2 : 0;
    world.add(group);
    door.mesh = group;
    door.seal = seal;
    door.light = new THREE.PointLight(theme.torch, 1.1, 9, 2);
    door.light.position.set(p.x, 2.2, p.z); world.add(door.light);
  }

  function createKey() {
    const p = tileToWorld(keyRoom.cx, keyRoom.cy);
    const group = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe9bc5d, emissive: 0x6b4312, emissiveIntensity: 0.75, metalness: 0.8, roughness: 0.25 });
    const bow = new THREE.Mesh(shared.torus, goldMat); bow.scale.set(0.26, 0.26, 0.26); bow.position.y = 0.32;
    const shaft = new THREE.Mesh(shared.box, goldMat); shaft.scale.set(0.07, 0.65, 0.07); shaft.position.y = -0.12;
    const tooth = new THREE.Mesh(shared.box, goldMat); tooth.scale.set(0.22, 0.07, 0.07); tooth.position.set(0.08, -0.4, 0);
    group.add(bow, shaft, tooth);
    group.position.set(p.x, 1.05, p.z);
    world.add(group);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc65c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(2.4, 2.4, 1); group.add(glow);
    const light = new THREE.PointLight(0xffb84e, 1.25, 8, 2); light.position.set(p.x, 1.5, p.z); world.add(light);
    keyPickup = { mesh: group, taken: false, x: p.x, z: p.z, light };
  }

  function createChest() {
    const p = tileToWorld(bossRoom.cx, bossRoom.cy);
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x4b2418, roughness: 0.7, metalness: 0.05 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd6a345, metalness: 0.82, roughness: 0.25 });
    const base = new THREE.Mesh(shared.box, wood); base.scale.set(1.8, 0.85, 1.1); base.position.y = 0.55; group.add(base);
    for (const x of [-0.72, 0, 0.72]) {
      const band = new THREE.Mesh(shared.box, goldMat); band.scale.set(0.1, 0.9, 1.14); band.position.set(x, 0.56, 0); group.add(band);
    }
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 1, -0.52);
    const lid = new THREE.Mesh(shared.box, wood); lid.scale.set(1.8, 0.45, 1.1); lid.position.set(0, 0.16, 0.52); lidPivot.add(lid);
    const lidBand = new THREE.Mesh(shared.box, goldMat); lidBand.scale.set(0.14, 0.48, 1.14); lidBand.position.set(0, 0.17, 0.52); lidPivot.add(lidBand);
    group.add(lidPivot);
    const lock = new THREE.Mesh(shared.box, goldMat); lock.scale.set(0.28, 0.38, 0.12); lock.position.set(0, 0.85, 0.58); group.add(lock);
    const inner = new THREE.Mesh(shared.octa, new THREE.MeshBasicMaterial({ color: 0xffd676 }));
    inner.scale.set(0.7, 0.25, 0.4); inner.position.y = 0.95; group.add(inner);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc35a, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(4.5, 3, 1); glow.position.y = 1.2; group.add(glow);
    for (let i = 0; i < 34; i++) {
      const coin = new THREE.Mesh(shared.cylinder, goldMat);
      const a = Math.random() * Math.PI * 2, r = rand(1, 2.25);
      coin.scale.set(0.16, 0.035, 0.16); coin.position.set(Math.cos(a) * r, 0.03 + (Math.random() < .2 ? .04 : 0), Math.sin(a) * r);
      coin.rotation.y = Math.random() * Math.PI; group.add(coin);
    }
    group.position.set(p.x, 0, p.z + Math.min(room_safe(bossRoom.h), 2.2));
    group.rotation.y = Math.PI;
    world.add(group);
    const light = new THREE.PointLight(0xffb64c, 0.7, 10, 2); light.position.set(p.x, 1.8, p.z); world.add(light);
    chest = { mesh: group, lidPivot, glow, light, x: group.position.x, z: group.position.z, opened: false, openTime: 0 };
  }
  function room_safe(v) { return Math.max(0, v * TILE / 2 - 0.8); }

  function addDust() {
    const positions = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) { positions[i * 3] = rand(-8, 8); positions[i * 3 + 1] = rand(0.1, WALL_HEIGHT); positions[i * 3 + 2] = rand(-8, 8); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(g, new THREE.PointsMaterial({ color: theme.torch, size: 0.025, transparent: true, opacity: 0.5, depthWrite: false }));
        points.userData.dust = true;
    world.add(points); particles.push(points);
  }

  function disposeWorld() {
    if (!world) return;
    scene.remove(world);
    world.traverse((obj) => {
      if (obj.geometry && !Object.values(shared).includes(obj.geometry)) obj.geometry.dispose();
      if (obj.material) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of materials) {
          if (!Object.values(materialCache).includes(mat)) mat.dispose();
        }
      }
    });
  }

  function buildFloor(index) {
    disposeWorld();
    floorIndex = index;
    theme = THEMES[index];
    world = new THREE.Group(); scene.add(world);
    scene.background = new THREE.Color(theme.fog);
    scene.fog = new THREE.FogExp2(theme.fog, 0.038 + index * 0.002);
        world.add(new THREE.HemisphereLight(theme.ambient, 0x09090d, 0.28));
    monsters = []; projectiles = []; pickups = []; torches = []; particles = [];
    boss = null; chest = null; keyPickup = null; bossActive = false; bossDefeated = false;
    hasKey = false; explored = new Set(); floorTime = 0; interactTarget = null;
    generateDungeon(index);
    buildDungeonGeometry();
    addArchitecture();
    placeTorches();
    createDoor();
    createKey();
    createChest();
    addDust();
    const start = tileToWorld(startRoom.cx, startRoom.cy);
    player.x = start.x; player.z = start.z;
    player.yaw = 0; player.pitch = 0;
    player.blocking = false; player.dodge = 0; player.invuln = 0; player.dodgeCooldown = 0;
    player.stamina = player.maxStamina;
        swordSwing = 0; swordCooldown = 0; attackQueued = false;
    spawnMonsters();
    flowField = new Int32Array(gridW * gridH); flowField.fill(-1);
    updateFlowField();
    updateTorchLights(true);
    updateCamera(0);
    ui.floorNumber.textContent = `FLOOR ${ROMAN[index]}`;
    ui.floorName.textContent = theme.name;
    ui.bossName.textContent = theme.boss.toUpperCase();
    ui.bossTitle.textContent = theme.bossTitle;
    ui.boss.hidden = true;
    setObjective("Find the Warden Key · The sealed sanctum lies beyond");
    floorSnapshot = { gold, score, relics, kills: player.kills, level: player.level, xp: player.xp, nextXp: player.nextXp, maxHp: player.maxHp, damage: player.damage, potions: player.potions };
    save.deepest = Math.max(save.deepest, index + 1); persist();
    updateAttractStats();
    updateHUD();
    drawMinimap();
  }

  function setObjective(text) { ui.objective.textContent = text; }
  function toast(text, kind = "") {
    const el = document.createElement("div");
    el.className = `toast ${kind}`; el.textContent = text;
    ui.toasts.appendChild(el);
    setTimeout(() => el.remove(), 3600);
    while (ui.toasts.children.length > 4) ui.toasts.firstChild.remove();
  }

  function updateCamera(dt) {
    player.bob += dt * (keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD ? 10 : 2);
    const bobAmount = state === "playing" ? Math.sin(player.bob) * (player.dodge > 0 ? 0.015 : 0.035) : 0;
    camera.position.set(player.x, 1.62 + bobAmount + shake * rand(-1, 1) * 0.04, player.z);
    camera.rotation.set(player.pitch + shake * rand(-1, 1) * 0.01, player.yaw, 0);
  }

  function updatePlayer(dt) {
    player.dodgeCooldown = Math.max(0, player.dodgeCooldown - dt);
    player.invuln = Math.max(0, player.invuln - dt);
    swordCooldown = Math.max(0, swordCooldown - dt);
    let forward = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    let strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (isTouch) { forward += touchMove.y; strafe += touchMove.x; }
    const length = Math.hypot(forward, strafe);
    if (length > 1) { forward /= length; strafe /= length; }
    player.blocking = (keys.ShiftLeft || keys.ShiftRight || mouseGuard || touchGuard) && player.stamina > 2 && player.dodge <= 0;
    const speed = player.speed * (player.blocking ? 0.52 : 1);
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    let dx = (-sin * forward + cos * strafe) * speed * dt;
    let dz = (-cos * forward - sin * strafe) * speed * dt;
    if (player.dodge > 0) {
      player.dodge -= dt;
      dx = player.dodgeX * 9.5 * dt; dz = player.dodgeZ * 9.5 * dt;
          moveBody(player, dx, dz, player.radius);
      if (Math.random() < 0.55) spawnAfterimage();
    } else {
      moveBody(player, dx, dz, player.radius);
    }
    if (length > 0.1 && player.dodge <= 0) {
      player.step += dt * speed;
      if (player.step > 2.4) { player.step = 0; sfx("step"); }
      player.stamina = Math.min(player.maxStamina, player.stamina + 10 * dt);
    } else {
      player.stamina = Math.min(player.maxStamina, player.stamina + 18 * dt);
    }
    if (swordSwing > 0) {
      swordSwing -= dt;
      if (!attackResolved && swordSwing < 0.25) { attackResolved = true; resolveSwordHit(); }
    }
    if (attackQueued) { attackQueued = false; beginAttack(); }
    updateSword(dt);
  }

  function beginAttack() {
    if (state !== "playing" || swordCooldown > 0 || player.dodge > 0 || player.blocking) return;
    swordSwing = 0.38; swordCooldown = 0.4; attackResolved = false;
    sfx("swing");
  }

  function updateSword(dt) {
    const t = swordSwing > 0 ? 1 - swordSwing / 0.38 : 0;
    let rx = -0.25, ry = 0.1, rz = -0.35, px = 0, py = 0;
    if (swordSwing > 0) {
      const arc = Math.sin(t * Math.PI);
      rz = -0.35 - arc * 2.15;
      rx = -0.25 + arc * 0.72;
      ry = 0.1 + arc * 0.45;
      px = -arc * 0.27; py = arc * 0.1;
    } else if (player.blocking) {
      rx = 0.65; rz = 0.85; px = -0.2; py = 0.14;
    } else if (player.dodge > 0) {
      rz = -1.05; rx = 0.3;
    }
    sword.rotation.x = lerp(sword.rotation.x, rx, Math.min(1, dt * 22));
    sword.rotation.y = lerp(sword.rotation.y, ry, Math.min(1, dt * 22));
    sword.rotation.z = lerp(sword.rotation.z, rz, Math.min(1, dt * 22));
    viewModel.position.x = lerp(viewModel.position.x, 0.48 + px, Math.min(1, dt * 20));
    viewModel.position.y = lerp(viewModel.position.y, -0.46 + py + Math.sin(player.bob * 0.5) * 0.009, Math.min(1, dt * 20));
  }

  function spawnAfterimage() {
    if (particles.length > 12) return;
    const ghost = new THREE.Mesh(shared.octa, new THREE.MeshBasicMaterial({ color: theme.torch, transparent: true, opacity: 0.16, depthWrite: false }));
    ghost.scale.set(0.3, 0.8, 0.3); ghost.position.set(player.x, 0.9, player.z);
    world.add(ghost); particles.push(ghost);
    setTimeout(() => { world.remove(ghost); ghost.geometry = null; ghost.material.dispose(); const i = particles.indexOf(ghost); if (i >= 0) particles.splice(i, 1); }, 250);
  }