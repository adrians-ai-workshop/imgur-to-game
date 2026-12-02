// Combat, monster behavior, boss patterns, and encounter rules.

const ENEMY_STATS = [
  { hp: 42, speed: 2.15, damage: 9, xp: 17, scale: 0.82, color: 0x64878b, name: "Drowned Husk" },
  { hp: 58, speed: 2.55, damage: 12, xp: 23, scale: 0.88, color: 0x9d6547, name: "Cinder Imp" },
  { hp: 78, speed: 1.95, damage: 15, xp: 29, scale: 0.98, color: 0x607653, name: "Briar Stalker" },
  { hp: 98, speed: 2.25, damage: 18, xp: 37, scale: 1.05, color: 0x635879, name: "Choir Wraith" },
  { hp: 120, speed: 2.45, damage: 22, xp: 46, scale: 1.12, color: 0x825357, name: "Hollow Sentinel" }
];

function buildHumanoidMonster(enemy, brute = false) {
  const t = theme;
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: enemy.color, roughness: 0.78, metalness: brute ? 0.28 : 0.05 });
  const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(enemy.color).multiplyScalar(0.38), roughness: 0.9 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xb8ad91, roughness: 0.75 });
  const glow = new THREE.MeshBasicMaterial({ color: t.torch });
  const body = new THREE.Mesh(brute ? shared.octa : shared.sphere, skin);
  body.scale.set(brute ? 0.72 : 0.52, brute ? 0.95 : 0.78, brute ? 0.52 : 0.4);
  body.position.y = brute ? 1.25 : 1.05;
  root.add(body);
  const head = new THREE.Mesh(shared.sphere, skin);
  head.scale.set(0.36, 0.4, 0.35); head.position.y = brute ? 2.18 : 1.93; root.add(head);
  const jaw = new THREE.Mesh(shared.box, dark); jaw.scale.set(0.29, 0.14, 0.28); jaw.position.set(0, 1.82, 0.21); root.add(jaw);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(shared.sphere, glow); eye.scale.setScalar(0.05); eye.position.set(side * 0.13, 2.0, 0.3); root.add(eye);
    const arm = new THREE.Group();
    const upper = new THREE.Mesh(shared.cylinder, skin); upper.scale.set(0.14, 0.75, 0.14); upper.position.y = -0.32; arm.add(upper);
    const claw = new THREE.Mesh(shared.cone, bone); claw.scale.set(0.16, 0.5, 0.16); claw.position.y = -0.85; claw.rotation.z = Math.PI; arm.add(claw);
    arm.position.set(side * (brute ? 0.68 : 0.52), 1.63, 0);
    arm.rotation.z = side * -0.18;
    root.add(arm);
    const leg = new THREE.Mesh(shared.cylinder, dark); leg.scale.set(0.16, 0.8, 0.16); leg.position.set(side * 0.23, 0.42, 0); root.add(leg);
    if (brute || floorIndex >= 2) {
      const horn = new THREE.Mesh(shared.cone, bone); horn.scale.set(0.13, 0.55, 0.13);
      horn.position.set(side * 0.24, 2.45, -0.03); horn.rotation.z = side * -0.35; root.add(horn);
    }
  }
  const sigil = new THREE.Mesh(shared.octa, glow); sigil.scale.setScalar(0.14); sigil.position.set(0, 1.25, 0.4); root.add(sigil);
  root.scale.setScalar(enemy.scale);
  root.userData = { body, head, jaw, sigil, leftArm: root.children.find((c) => c.type === "Group") };
  return root;
}

function buildWraith(enemy) {
  const root = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: enemy.color, transparent: true, opacity: 0.82, roughness: 0.9 });
  const glow = new THREE.MeshBasicMaterial({ color: theme.torch });
  const body = new THREE.Mesh(shared.cone, cloth); body.scale.set(0.75, 1.8, 0.75); body.position.y = 1.05; root.add(body);
  const hood = new THREE.Mesh(shared.sphere, cloth); hood.scale.set(0.47, 0.56, 0.43); hood.position.y = 1.93; root.add(hood);
  const face = new THREE.Mesh(shared.sphere, new THREE.MeshBasicMaterial({ color: 0x08070a })); face.scale.set(0.3, 0.34, 0.08); face.position.set(0, 1.9, 0.36); root.add(face);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(shared.sphere, glow); eye.scale.set(0.055, 0.035, 0.035); eye.position.set(side * 0.11, 1.96, 0.44); root.add(eye);
    const arm = new THREE.Mesh(shared.cylinder, cloth); arm.scale.set(0.13, 0.95, 0.13); arm.position.set(side * 0.62, 1.25, 0); arm.rotation.z = side * -0.6; root.add(arm);
  }
  root.scale.setScalar(enemy.scale);
  root.userData = { body, head: hood, jaw: face };
  return root;
}

function createMonster(i, j, type = "normal") {
  const base = ENEMY_STATS[floorIndex];
  const brute = type === "brute";
  const scale = 1 + floorIndex * 0.17;
  const enemy = {
    type, x: 0, z: 0, hp: base.hp * scale * (brute ? 1.8 : 1), maxHp: base.hp * scale * (brute ? 1.8 : 1),
    speed: base.speed * (brute ? 0.75 : 1) * rand(0.9, 1.08), damage: base.damage * (brute ? 1.45 : 1),
    xp: Math.round(base.xp * (brute ? 1.7 : 1)), scale: base.scale * (brute ? 1.35 : 1) * rand(0.93, 1.07),
    color: base.color, name: brute ? `${theme.mote} Brute` : base.name,
    attackTimer: rand(0, 0.8), attackWindup: 0, cooldown: rand(0.3, 1), flash: 0, dead: false,
    pathTimer: Math.random(), strafe: Math.random() < 0.5 ? -1 : 1, strafeTimer: rand(1, 3),
    spawn: 0, alert: 0, nextRanged: rand(1.2, 2.4)
  };
  const openTile = findOpenTile(i, j);
    if (!openTile) return null;
    const p = tileToWorld(openTile.i, openTile.j);
  enemy.x = p.x; enemy.z = p.z;
  enemy.mesh = (floorIndex === 3 || type === "wraith") && !brute ? buildWraith(enemy) : buildHumanoidMonster(enemy, brute);
  enemy.mesh.position.set(enemy.x, 0, enemy.z);
  enemy.mesh.scale.multiplyScalar(0.02);
  world.add(enemy.mesh);
  monsters.push(enemy);
  return enemy;
}

function spawnMonsters() {
  const random = makeRng(333 + floorIndex * 991 + ((Math.random() * 9999) | 0));
  for (let n = 1; n < rooms.length - 1; n++) {
    const room = rooms[n];
    if (room === keyRoom) {
      for (let k = 0; k < 2; k++) createMonster(room.x + 1 + ((random() * Math.max(1, room.w - 2)) | 0), room.y + ((random() * room.h) | 0), k === 0 ? "brute" : "normal");
      continue;
    }
    const count = 1 + ((random() * (2 + (floorIndex > 1 ? 1 : 0))) | 0);
    for (let k = 0; k < count; k++) {
      const i = room.x + ((random() * room.w) | 0), j = room.y + ((random() * room.h) | 0);
      if (Math.hypot(i - startRoom.cx, j - startRoom.cy) < 3) continue;
      const roll = random();
      createMonster(i, j, roll < 0.17 + floorIndex * 0.025 ? "brute" : roll > 0.76 && floorIndex >= 1 ? "wraith" : "normal");
    }
  }
  for (let k = 0; k < 2; k++) {
    const i = bossRoom.x + 1 + ((random() * Math.max(1, bossRoom.w - 2)) | 0);
    const j = bossRoom.y + 1 + ((random() * Math.max(1, bossRoom.h - 2)) | 0);
    createMonster(i, j, "normal");
  }
}

function createBoss() {
  const stats = [
    { hp: 400, speed: 1.8, damage: 15, scale: 1.4 },
    { hp: 540, speed: 2.1, damage: 18, scale: 1.5 },
    { hp: 700, speed: 1.85, damage: 21, scale: 1.62 },
    { hp: 880, speed: 2.2, damage: 24, scale: 1.55 },
    { hp: 1250, speed: 2.05, damage: 29, scale: 1.9 }
  ][floorIndex];
  const p = tileToWorld(bossRoom.cx, bossRoom.cy);
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: [0x426c70, 0x934b31, 0x4e673d, 0x4a3c68, 0x73343b][floorIndex], roughness: 0.62, metalness: floorIndex === 1 || floorIndex === 4 ? 0.42 : 0.08 });
  const armor = new THREE.MeshStandardMaterial({ color: 0x29282b, metalness: 0.75, roughness: 0.4 });
  const glow = new THREE.MeshBasicMaterial({ color: theme.torch });
  const bone = new THREE.MeshStandardMaterial({ color: 0xc0b398, roughness: 0.66 });
  const body = new THREE.Mesh(shared.octa, skin); body.scale.set(0.95, 1.25, 0.72); body.position.y = 1.75; root.add(body);
  const head = new THREE.Mesh(shared.sphere, skin); head.scale.set(0.52, 0.58, 0.47); head.position.y = 3.1; root.add(head);
  const crown = new THREE.Group();
  const band = new THREE.Mesh(shared.torus, armor); band.scale.set(0.43, 0.43, 0.43); band.rotation.x = Math.PI / 2; crown.add(band);
  for (let n = 0; n < 7; n++) {
    const a = n / 7 * Math.PI * 2;
    const spike = new THREE.Mesh(shared.cone, n % 2 ? bone : armor); spike.scale.set(0.12, 0.58, 0.12);
    spike.position.set(Math.cos(a) * 0.4, 0.28, Math.sin(a) * 0.4); spike.rotation.z = Math.cos(a) * 0.23; spike.rotation.x = Math.sin(a) * 0.23; crown.add(spike);
  }
  crown.position.y = 3.62; root.add(crown);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(shared.sphere, glow); eye.scale.set(0.09, 0.06, 0.05); eye.position.set(side * 0.18, 3.17, 0.42); root.add(eye);
    const pauldron = new THREE.Mesh(shared.sphere, armor); pauldron.scale.set(0.55, 0.3, 0.58); pauldron.position.set(side * 0.9, 2.45, 0); root.add(pauldron);
    const arm = new THREE.Mesh(shared.cylinder, skin); arm.scale.set(0.25, 1.15, 0.25); arm.position.set(side * 0.95, 1.55, 0); arm.rotation.z = side * -0.15; root.add(arm);
    const leg = new THREE.Mesh(shared.cylinder, armor); leg.scale.set(0.3, 1.1, 0.3); leg.position.set(side * 0.42, 0.6, 0); root.add(leg);
    const horn = new THREE.Mesh(shared.cone, bone); horn.scale.set(0.22, 1.05, 0.22); horn.position.set(side * 0.45, 3.6, -0.1); horn.rotation.z = side * -0.6; root.add(horn);
  }
  const weapon = new THREE.Group();
  const haft = new THREE.Mesh(shared.cylinder, armor); haft.scale.set(0.09, 2.2, 0.09); weapon.add(haft);
  const blade = new THREE.Mesh(shared.cone, floorIndex === 1 ? glow : bone); blade.scale.set(0.35, 0.9, 0.14); blade.position.y = 1.25; weapon.add(blade);
  if (floorIndex === 0) {
    blade.scale.set(0.45, 0.9, 0.45); blade.rotation.x = Math.PI / 2; blade.position.set(0, 1.2, 0.3);
  }
  if (floorIndex === 2) {
    for (let n = 0; n < 4; n++) { const thorn = new THREE.Mesh(shared.cone, bone); thorn.scale.setScalar(.14); thorn.position.set(0, 0.8 + n * .3, .2); thorn.rotation.x = 1; weapon.add(thorn); }
  }
  weapon.position.set(1.1, 1.45, .3); weapon.rotation.z = -.25; root.add(weapon);
  const core = new THREE.Mesh(shared.octa, glow); core.scale.setScalar(.27); core.position.set(0, 1.9, .7); root.add(core);
  root.scale.setScalar(stats.scale);
  root.position.set(p.x, 0, p.z - Math.min(4, bossRoom.h));
  world.add(root);
  boss = {
    mesh: root, x: root.position.x, z: root.position.z, hp: stats.hp, maxHp: stats.hp,
    speed: stats.speed, damage: stats.damage, scale: stats.scale, state: "dormant",
    attackTimer: 1.6, pattern: 0, windup: 0, flash: 0, spawn: 0, turn: 0,
    weapon, core, crown, phase: 1, chargeX: 0, chargeZ: 0, shots: 0, summonCount: 0
  };
  boss.mesh.visible = false;
}

function activateBoss() {
  if (bossActive || bossDefeated) return;
  if (!boss) createBoss();
  bossActive = true;
  boss.mesh.visible = true;
  boss.state = "intro";
  boss.spawn = 0;
  ui.boss.hidden = false;
  setObjective(`Slay ${theme.boss} · Claim the great treasure`);
  toast(`${theme.boss.toUpperCase()} — ${theme.bossTitle}`, "bad");
  sfx("boss");
  shake = 0.55;
}

function damageMonster(enemy, amount, knockX = 0, knockZ = 0, heavy = false) {
  if (enemy.dead || enemy.spawn < 0.4) return;
  enemy.hp -= amount;
  enemy.alert = 1;
  enemy.flash = 0.13;
  moveBody(enemy, knockX, knockZ, 0.42 * enemy.scale);
  burst(enemy.x, 1.1 * enemy.scale, enemy.z, enemy.color, heavy ? 11 : 6, heavy ? 4 : 2.5);
  sfx(heavy ? "heavyHit" : "hit");
  if (enemy.hp <= 0) killMonster(enemy);
}

function killMonster(enemy) {
  if (enemy.dead) return;
  enemy.dead = true;
  enemy.deathTime = 0;
  player.kills++;
  const coins = 3 + ((Math.random() * 8) | 0) + floorIndex * 2;
  gold += coins; score += Math.round(enemy.xp * 10);
  gainXp(enemy.xp);
  burst(enemy.x, 1.1 * enemy.scale, enemy.z, enemy.color, 18, 4.5);
  if (Math.random() < 0.27) spawnPickup(enemy.x, enemy.z, Math.random() < 0.72 ? "health" : "potion");
  for (let n = 0; n < 3; n++) {
    if (Math.random() < .7) spawnPickup(enemy.x + rand(-.5, .5), enemy.z + rand(-.5, .5), "coin");
  }
  toast(`${enemy.name} falls · +${enemy.xp} XP · ${coins} gold`, "good");
  sfx("kill");
}

function damageBoss(amount, heavy = false) {
  if (!bossActive || bossDefeated || boss.state === "intro" || boss.state === "transition") return;
  const phaseMultiplier = boss.phase === 1 ? 1 : 0.92;
  boss.hp -= amount * phaseMultiplier;
  boss.flash = 0.12;
  shake = Math.max(shake, heavy ? 0.35 : 0.14);
  burst(boss.x, 2.1 * boss.scale, boss.z, theme.torch, heavy ? 14 : 7, heavy ? 4 : 2.5);
  sfx(heavy ? "heavyHit" : "hit");
  if (boss.hp <= 0) defeatBoss();
  else if (boss.hp < boss.maxHp * 0.5 && boss.phase === 1) {
    boss.phase = 2; boss.state = "transition"; boss.windup = 0;
    boss.hp = Math.max(boss.hp, boss.maxHp * 0.3);
    toast(`${theme.boss.toUpperCase()} ENRAGES`, "bad");
    shake = 0.8; sfx("enrage");
    for (let n = 0; n < 3; n++) {
      const a = n / 3 * Math.PI * 2;
      createMonster(bossRoom.cx + Math.round(Math.cos(a) * 2), bossRoom.cy + Math.round(Math.sin(a) * 2), "normal");
      monsters[monsters.length - 1].spawn = 0.5;
    }
  }
}

function defeatBoss() {
  if (bossDefeated) return;
  bossDefeated = true;
  boss.state = "dying";
  boss.windup = 0;
  ui.boss.hidden = true;
  gold += 150 + floorIndex * 60;
  score += 2500 * (floorIndex + 1);
  relics++;
  shake = 1;
  burst(boss.x, 2.2 * boss.scale, boss.z, theme.torch, 75, 8);
  burst(boss.x, 1.4 * boss.scale, boss.z, 0xffd273, 45, 5);
  for (let n = 0; n < 8; n++) spawnPickup(boss.x + rand(-2, 2), boss.z + rand(-2, 2), n < 2 ? "potion" : "coin");
  chest.mesh.userData.unlocked = true;
  setObjective("The great treasure is unsealed · Open the boss hoard");
  toast("THE WARDEN FALLS — THE GREAT HOARD IS YOURS", "good");
  sfx("bossDown");
  setTimeout(() => {
    if (boss && boss.mesh) { world.remove(boss.mesh); boss.mesh = null; }
  }, 2100);
}

function spawnProjectile(x, y, z, dx, dz, speed, damage, kind = "magic", gravity = 0) {
  const color = kind === "fire" ? 0xff7938 : kind === "thorn" ? 0x8bbf61 : kind === "royal" ? 0xffc36a : theme.torch;
  const mesh = new THREE.Mesh(kind === "thorn" ? shared.octa : shared.sphere, new THREE.MeshBasicMaterial({ color }));
  mesh.scale.setScalar(kind === "fire" ? 0.19 : 0.15);
  mesh.position.set(x, y, z);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(1.1, 1.1, 1); mesh.add(glow);
  world.add(mesh);
  projectiles.push({ x, y, z, dx, dz, speed, damage, kind, gravity, mesh, life: 6, radius: kind === "fire" ? .34 : .25 });
}

function updateProjectiles(dt) {
  for (let n = projectiles.length - 1; n >= 0; n--) {
    const p = projectiles[n];
    p.life -= dt;
    p.x += p.dx * p.speed * dt;
    p.z += p.dz * p.speed * dt;
    p.y += p.gravity * dt;
    if (p.gravity) p.gravity -= 9.8 * dt;
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.rotation.x += dt * 5; p.mesh.rotation.y += dt * 7;
    if (isSolidWorld(p.x, p.z) || p.y < 0 || p.life <= 0) {
      burst(p.x, Math.max(.1, p.y), p.z, theme.torch, p.kind === "fire" ? 14 : 6, 2.5);
      if (p.kind === "fire") {
        const d = distance2D(p.x, p.z, player.x, player.z);
        if (d < 2.1) hurtPlayer((1 - d / 2.8) * p.damage, p.x, p.z);
      }
      removeProjectile(n);
      continue;
    }
    const d = distance2D(p.x, p.z, player.x, player.z);
    if (d < p.radius + .4 && Math.abs(p.y - 1.1) < 1.15) {
      hurtPlayer(p.damage, p.x, p.z);
      burst(p.x, p.y, p.z, theme.torch, 8, 2);
      removeProjectile(n);
    }
  }
}

function removeProjectile(index) {
  const p = projectiles[index];
  world.remove(p.mesh);
  p.mesh.material.dispose();
  projectiles.splice(index, 1);
}

function spawnPickup(x, z, kind) {
  const group = new THREE.Group();
  if (kind === "health" || kind === "potion") {
    const red = kind === "health";
    const glass = new THREE.Mesh(shared.sphere, new THREE.MeshPhongMaterial({ color: red ? 0xb9364c : 0x525db5, emissive: red ? 0x4a0813 : 0x111844, shininess: 90 }));
    glass.scale.set(.18, .25, .18); group.add(glass);
    const neck = new THREE.Mesh(shared.cylinder, new THREE.MeshLambertMaterial({ color: 0xb9a580 })); neck.scale.set(.07, .14, .07); neck.position.y = .24; group.add(neck);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: red ? 0xe44f62 : 0x7387e8, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(1.3, 1.3, 1); group.add(glow);
  } else {
    const coin = new THREE.Mesh(shared.cylinder, new THREE.MeshStandardMaterial({ color: 0xe3af43, metalness: .82, roughness: .25 }));
    coin.scale.set(.2, .055, .2); coin.rotation.x = Math.PI / 2; group.add(coin);
  }
  group.position.set(x, .45, z);
  world.add(group);
  pickups.push({ kind, x, z, mesh: group, phase: Math.random() * 6.28, life: kind === "coin" ? 25 : 40 });
}

function updatePickups(dt) {
  for (let n = pickups.length - 1; n >= 0; n--) {
    const p = pickups[n];
    p.life -= dt; p.phase += dt * 2.3;
    p.mesh.position.y = .45 + Math.sin(p.phase) * .1; p.mesh.rotation.y += dt * 1.8;
    if (distance2D(p.x, p.z, player.x, player.z) < .78) {
      if (p.kind === "health") {
        if (player.hp >= player.maxHp) continue;
        player.hp = Math.min(player.maxHp, player.hp + 28 + floorIndex * 3);
        toast("Warmth returns · Vigor restored", "good"); sfx("potion");
      } else if (p.kind === "potion") {
        if (player.potions >= 6) continue;
        player.potions++; toast("Crimson vial acquired", "good"); sfx("pickup");
      } else {
        const amount = 2 + ((Math.random() * 6) | 0) + floorIndex;
        gold += amount; score += amount * 3; sfx("coin");
      }
      world.remove(p.mesh); pickups.splice(n, 1); continue;
    }
    if (p.life <= 0) { world.remove(p.mesh); pickups.splice(n, 1); }
  }
}

function burst(x, y, z, color, count = 8, speed = 3) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(shared.octa, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9 }));
    const s = rand(.025, .09); mesh.scale.setScalar(s); mesh.position.set(x, y, z);
    world.add(mesh);
    particles.push({ mesh, vx: rand(-speed, speed), vy: rand(.4, speed), vz: rand(-speed, speed), life: rand(.3, .85), maxLife: .85, particle: true });
  }
}

function updateParticles(dt) {
  for (let n = particles.length - 1; n >= 0; n--) {
    const p = particles[n];
    if (p.isPoints) { p.rotation.y += dt * .015; continue; }
        if (!p.particle) {
          if (p.userData && p.userData.dust) p.position.set(player.x, 0, player.z);
          continue;
        }
    p.life -= dt;
    p.vy -= 6.5 * dt;
    p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
    p.mesh.material.opacity = clamp(p.life / p.maxLife, 0, 1);
    p.mesh.rotation.x += dt * 5; p.mesh.rotation.z += dt * 4;
    if (p.life <= 0 || p.mesh.position.y < 0) {
      world.remove(p.mesh); p.mesh.material.dispose(); particles.splice(n, 1);
    }
  }
}

function updateFlowField() {
  flowField.fill(-1);
  const pt = worldToTile(player.x, player.z);
  const queue = [pt.j * gridW + pt.i];
  flowField[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head], i = current % gridW, j = (current / gridW) | 0;
    for (const [ni, nj] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (!isFloor(ni, nj)) continue;
      const id = nj * gridW + ni;
      if (flowField[id] !== -1) continue;
      flowField[id] = flowField[current] + 1;
      queue.push(id);
    }
  }
}

function flowDirection(x, z) {
  const tile = worldToTile(x, z);
  let best = flowField[tile.j * gridW + tile.i];
  if (best <= 0) return { x: 0, z: 0 };
  let bi = tile.i, bj = tile.j;
  for (const [ni, nj] of [[tile.i + 1, tile.j], [tile.i - 1, tile.j], [tile.i, tile.j + 1], [tile.i, tile.j - 1]]) {
    if (!isFloor(ni, nj)) continue;
    const v = flowField[nj * gridW + ni];
    if (v >= 0 && (best < 0 || v < best)) { best = v; bi = ni; bj = nj; }
  }
  const p = tileToWorld(bi, bj);
  const d = Math.hypot(p.x - x, p.z - z) || 1;
  return { x: (p.x - x) / d, z: (p.z - z) / d };
}

function updateMonsters(dt) {
  for (let n = monsters.length - 1; n >= 0; n--) {
    const e = monsters[n];
    if (e.dead) {
      e.deathTime += dt;
      e.mesh.rotation.z = Math.min(Math.PI / 2, e.deathTime * 2.4);
      e.mesh.position.y = -e.deathTime * .35;
      e.mesh.scale.multiplyScalar(Math.max(0.94, 1 - dt * .65));
      if (e.deathTime > .8) { world.remove(e.mesh); monsters.splice(n, 1); }
      continue;
    }
    if (e.spawn < 1) {
      e.spawn = Math.min(1, e.spawn + dt * 1.7);
      const target = e.scale * Math.min(1, e.spawn * 1.6);
      e.mesh.scale.setScalar(target * (1 + Math.sin(e.spawn * 13) * .08));
    }
    e.attackTimer -= dt; e.cooldown -= dt; e.flash = Math.max(0, e.flash - dt);
    e.strafeTimer -= dt;
    if (e.strafeTimer <= 0) { e.strafe *= -1; e.strafeTimer = rand(1, 3); }
    const dx = player.x - e.x, dz = player.z - e.z;
    const dist = Math.hypot(dx, dz) || .001;
    const sees = dist < 14 && lineOfSight(e.x, e.z, player.x, player.z);
        if (sees) e.alert = 1;
    let mx = 0, mz = 0;
    if (e.alert && e.spawn >= .7) {
      const flow = flowDirection(e.x, e.z);
      const useDirect = sees || dist < 4.5;
      const dirX = useDirect ? dx / dist : flow.x, dirZ = useDirect ? dz / dist : flow.z;
      const desired = e.type === "wraith" ? 6.2 : e.type === "brute" ? 1.6 : 1.25;
      if (dist > desired || !sees) { mx = dirX; mz = dirZ; }
      if (dist < desired + 1.8 && sees) {
        mx += -dirZ * e.strafe * .46; mz += dirX * e.strafe * .46;
      }
      if (e.attackTimer <= 0 && dist < (e.type === "brute" ? 2.35 : 1.85) * e.scale + .35 && sees) {
        e.attackWindup = .45; e.attackTimer = e.type === "brute" ? 1.65 : 1.15;
        e.strafe *= -1;
      }
      if ((e.type === "wraith" || floorIndex === 3) && dist < 11 && dist > 2.4 && sees) {
        e.nextRanged -= dt;
        if (e.nextRanged <= 0) {
          const lead = dist / 7;
          const tx = player.x + (-Math.sin(player.yaw)) * lead * .4;
          const tz = player.z + (-Math.cos(player.yaw)) * lead * .4;
          const d = Math.hypot(tx - e.x, tz - e.z) || 1;
          spawnProjectile(e.x, 1.5 * e.scale, e.z, (tx - e.x) / d, (tz - e.z) / d, 6.5 + floorIndex * .35, e.damage * .7, floorIndex === 3 ? "magic" : "thorn");
          e.nextRanged = rand(2.1, 3.3);
        }
      }
    }
    if (e.attackWindup > 0) {
      e.attackWindup -= dt;
      e.mesh.rotation.x = -Math.sin((1 - clamp(e.attackWindup / .45, 0, 1)) * Math.PI) * .18;
      if (e.attackWindup <= 0) {
        e.mesh.rotation.x = 0;
        if (dist < (e.type === "brute" ? 2.55 : 1.95) * e.scale + .55) hurtPlayer(e.damage, e.x, e.z);
        if (e.type === "brute") { shake = Math.max(shake, .18); sfx("slam"); }
      }
    }
    const ml = Math.hypot(mx, mz);
    if (ml > .1 && e.attackWindup <= 0) {
      mx /= ml; mz /= ml;
      moveBody(e, mx * e.speed * dt, mz * e.speed * dt, .38 * e.scale);
      e.mesh.rotation.y = Math.atan2(mx, mz);
      e.mesh.position.y = Math.sin(elapsed * 7 + e.x) * .035;
    }
    for (const other of monsters) {
      if (other === e || other.dead) continue;
      const sx = e.x - other.x, sz = e.z - other.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0 && sd < .75 * (e.scale + other.scale)) moveBody(e, sx / sd * dt * .55, sz / sd * dt * .55, .38 * e.scale);
    }
    e.mesh.position.x = e.x; e.mesh.position.z = e.z;
    const mats = [];
    e.mesh.traverse((o) => { if (o.material && o.material.emissive) mats.push(o.material); });
    for (const mat of mats) mat.emissive.setHex(e.flash > 0 ? 0x663333 : 0x000000);
  }
}

function updateBoss(dt) {
  if (!boss || !bossActive || bossDefeated || !boss.mesh) return;
  boss.flash = Math.max(0, boss.flash - dt);
  const dx = player.x - boss.x, dz = player.z - boss.z;
  const dist = Math.hypot(dx, dz) || .01;
  const nx = dx / dist, nz = dz / dist;
  boss.mesh.rotation.y = lerp(boss.mesh.rotation.y, Math.atan2(nx, nz), Math.min(1, dt * 4));
  boss.mesh.traverse((o) => { if (o.material && o.material.emissive && o.material !== boss.core.material) o.material.emissive.setHex(boss.flash > 0 ? 0x663333 : 0x000000); });
  if (boss.state === "intro") {
    boss.spawn += dt;
    boss.mesh.scale.setScalar(boss.scale * Math.min(1, boss.spawn * .75));
    boss.mesh.position.y = Math.sin(boss.spawn * 2) * .08;
    if (boss.spawn > 1.45) { boss.state = "stalk"; boss.attackTimer = .85; }
    return;
  }
  if (boss.state === "transition") {
    boss.windup += dt;
    boss.mesh.position.y = Math.sin(boss.windup * 11) * .16;
    boss.core.scale.setScalar(.27 + Math.sin(boss.windup * 14) * .1);
    if (boss.windup > 1.7) { boss.state = "stalk"; boss.attackTimer = .35; boss.mesh.position.y = 0; toast("The sanctum trembles with a second fury", "bad"); }
    return;
  }
  boss.attackTimer -= dt;
  const speed = boss.speed * (boss.phase === 2 ? 1.28 : 1);
  if (boss.state === "stalk") {
    if (dist > 2.5 * boss.scale) {
      const flow = flowDirection(boss.x, boss.z);
      const sees = lineOfSight(boss.x, boss.z, player.x, player.z);
      const mx = sees ? nx : flow.x, mz = sees ? nz : flow.z;
      moveBody(boss, mx * speed * dt, mz * speed * dt, .72 * boss.scale);
    }
    boss.mesh.position.y = Math.abs(Math.sin(elapsed * 3.7)) * .09;
    if (boss.attackTimer <= 0) {
      const patterns = floorIndex === 4 ? ["slam", "volley", "charge", "summon"] : ["slam", "volley", "charge"];
      let next = choose(patterns);
      if (next === boss.lastPattern && Math.random() < .7) next = choose(patterns);
      boss.lastPattern = next; boss.pattern = next;
      if (next === "slam") { boss.state = "slamWindup"; boss.windup = 0; }
      else if (next === "volley") { boss.state = "volleyWindup"; boss.windup = 0; boss.shots = 0; }
      else if (next === "charge") { boss.state = "chargeWindup"; boss.windup = 0; boss.chargeX = nx; boss.chargeZ = nz; }
      else { boss.state = "summonWindup"; boss.windup = 0; }
    }
  } else if (boss.state === "slamWindup") {
    boss.windup += dt;
    boss.weapon.rotation.z = -.25 - Math.sin(Math.min(1, boss.windup / .65) * Math.PI / 2) * 1.8;
    if (boss.windup > .65) {
      boss.state = "slamHit"; boss.windup = 0; boss.weapon.rotation.z = .85;
      shake = .5; sfx("slam");
      burst(boss.x + nx * 1.5, .2, boss.z + nz * 1.5, theme.torch, 24, 5);
      const reach = 4.2 * boss.scale;
      if (dist < reach) {
        const dot = (dx * nx + dz * nz) / (dist || 1);
        if (dot > .2 || dist < 2.8) hurtPlayer(boss.damage * 1.18, boss.x, boss.z);
      }
      for (let n = 0; n < (boss.phase === 2 ? 10 : 6); n++) {
        const a = n / (boss.phase === 2 ? 10 : 6) * Math.PI * 2;
        spawnProjectile(boss.x, .28, boss.z, Math.cos(a), Math.sin(a), 4.4, boss.damage * .46, floorIndex === 1 ? "fire" : "royal", 0);
      }
    }
  } else if (boss.state === "slamHit") {
    boss.windup += dt;
    if (boss.windup > .65) { boss.state = "stalk"; boss.attackTimer = boss.phase === 2 ? .55 : .9; boss.weapon.rotation.z = -.25; }
  } else if (boss.state === "volleyWindup") {
    boss.windup += dt;
    boss.core.scale.setScalar(.27 + Math.sin(boss.windup * 12) * .09);
    if (boss.windup > .13 * (boss.phase === 2 ? 7 : 5)) {
      boss.state = "stalk"; boss.attackTimer = boss.phase === 2 ? .8 : 1.25; boss.core.scale.setScalar(.27);
    } else if (boss.windup > boss.shots * .13) {
      boss.shots++;
      const spread = (boss.shots - (boss.phase === 2 ? 4 : 3)) * .12;
      const cs = Math.cos(spread), sn = Math.sin(spread);
      const pdx = nx * cs - nz * sn, pdz = nx * sn + nz * cs;
      spawnProjectile(boss.x, 2.25 * boss.scale, boss.z, pdx, pdz, 7.5 + floorIndex * .35, boss.damage * .65, floorIndex === 1 ? "fire" : floorIndex === 2 ? "thorn" : "magic", floorIndex === 1 ? 1.3 : 0);
      sfx("cast");
    }
  } else if (boss.state === "chargeWindup") {
    boss.windup += dt;
    boss.mesh.position.y = Math.sin(boss.windup * 18) * .06;
    if (boss.windup > .72) {
      boss.state = "charging"; boss.windup = 0; sfx("charge");
    }
  } else if (boss.state === "charging") {
    boss.windup += dt;
    const oldX = boss.x, oldZ = boss.z;
    moveBody(boss, boss.chargeX * speed * 3.1 * dt, boss.chargeZ * speed * 3.1 * dt, .65 * boss.scale);
    const moved = Math.hypot(boss.x - oldX, boss.z - oldZ);
    if (dist < 1.3 * boss.scale) { hurtPlayer(boss.damage * 1.35, boss.x, boss.z); boss.state = "recover"; boss.windup = 0; }
    if (moved < speed * dt * .4 || boss.windup > 1.15) {
      if (moved < .05) { shake = .55; sfx("slam"); burst(boss.x, .5, boss.z, theme.torch, 20, 4); }
      boss.state = "recover"; boss.windup = 0;
    }
  } else if (boss.state === "recover") {
    boss.windup += dt;
    if (boss.windup > (boss.phase === 2 ? .45 : .8)) { boss.state = "stalk"; boss.attackTimer = boss.phase === 2 ? .35 : .8; }
  } else if (boss.state === "summonWindup") {
    boss.windup += dt;
    boss.crown.rotation.y += dt * 5;
    if (boss.windup > .8) {
      boss.state = "stalk"; boss.attackTimer = 1.1; boss.crown.rotation.y = 0;
      const amount = boss.phase === 2 ? 3 : 2;
      for (let n = 0; n < amount; n++) {
        const a = Math.random() * Math.PI * 2;
        createMonster(bossRoom.cx + Math.round(Math.cos(a) * 2), bossRoom.cy + Math.round(Math.sin(a) * 2), "normal");
        monsters[monsters.length - 1].spawn = .35;
      }
      toast("The crown calls its guard", "bad"); sfx("cast");
    }
  }
  boss.mesh.position.x = boss.x; boss.mesh.position.z = boss.z;
  boss.weapon.rotation.x = Math.sin(elapsed * 2.1) * .07;
  boss.core.rotation.y += dt * 2;
}

function hurtPlayer(amount, sourceX, sourceZ) {
  if (state !== "playing" || player.invuln > 0 || player.dodge > 0) return;
  const dx = player.x - sourceX, dz = player.z - sourceZ;
  const d = Math.hypot(dx, dz) || 1;
  let finalDamage = amount;
  if (player.blocking) {
    const facingX = -Math.sin(player.yaw), facingZ = -Math.cos(player.yaw);
    const dot = (facingX * -dx / d + facingZ * -dz / d);
    if (dot > .15) {
      finalDamage *= .22;
      player.stamina = Math.max(0, player.stamina - amount * 1.4);
      burst(player.x - facingX * .45, 1.25, player.z - facingZ * .45, 0xffd486, 9, 2.8);
      sfx("block");
      if (player.stamina <= 0) { player.blocking = false; toast("Guard broken!", "bad"); }
    } else finalDamage *= .8;
  } else finalDamage *= .8;
  player.hp -= finalDamage;
  player.invuln = .38;
  shake = Math.min(.8, shake + finalDamage * .018);
  ui.damageFlash.style.opacity = String(clamp(finalDamage / 30, .25, .85));
  setTimeout(() => { ui.damageFlash.style.opacity = "0"; }, 80);
  moveBody(player, dx / d * .25, dz / d * .25, player.radius);
  sfx("hurt");
  if (player.hp <= 0) {
    player.hp = 0;
    die();
  }
}

function resolveSwordHit() {
  const facingX = -Math.sin(player.yaw), facingZ = -Math.cos(player.yaw);
  let hitSomething = false;
  let nearest = 2.75 + player.level * .025;
  const targets = monsters.filter((m) => !m.dead);
  if (bossActive && !bossDefeated && boss && boss.mesh) targets.push(boss);
  for (const target of targets) {
    const dx = target.x - player.x, dz = target.z - player.z;
    const dist = Math.hypot(dx, dz);
    const reach = nearest + (target === boss ? 1.1 * boss.scale : .35 * target.scale);
    if (dist > reach) continue;
    const dot = (dx * facingX + dz * facingZ) / (dist || 1);
    if (dot < .38) continue;
    if (!lineOfSight(player.x, player.z, target.x, target.z)) continue;
    if (dist < nearest + (target === boss ? 1.3 : .5)) {
      const heavy = player.stamina >= 22;
      const variance = rand(.88, 1.14);
      const amount = player.damage * variance * (heavy ? 1.45 : 1);
      if (heavy) player.stamina = Math.max(0, player.stamina - 15);
      if (target === boss) damageBoss(amount, heavy);
      else damageMonster(target, amount, facingX * (heavy ? .65 : .32), facingZ * (heavy ? .65 : .32), heavy);
      hitSomething = true;
      ui.crosshair.classList.add("in-range");
      setTimeout(() => ui.crosshair.classList.remove("in-range"), 100);
    }
  }
  if (!hitSomething) sfx("miss");
}

function gainXp(amount) {
  player.xp += amount;
  score += amount * 4;
  while (player.xp >= player.nextXp) {
    player.xp -= player.nextXp;
    player.level++;
    player.nextXp = Math.round(55 + (player.level - 1) * 38 + Math.pow(player.level - 1, 1.35) * 7);
    player.maxHp += 16;
    player.hp = Math.min(player.maxHp, player.hp + 38);
    player.damage += 5.5;
    player.maxStamina += 4;
    player.stamina = player.maxStamina;
    toast(`LEVEL ${player.level} — Vigor and sword-arm strengthened`, "good");
    burst(player.x, 1, player.z, 0xf4cf72, 30, 4);
    sfx("level");
  }
}