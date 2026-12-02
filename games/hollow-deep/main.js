// Interface, lighting, audio, input, and the main game loop.

let audioContext = null, masterGain = null, ambienceGain = null, ambienceNodes = [];
let muted = false;
let mouseGuard = false;
let touchGuard = false;
const touchMove = { x: 0, y: 0 };
let lookPointer = null, lastLookX = 0, lastLookY = 0;

function initAudio() {
  if (audioContext) {
    if (audioContext.state === "suspended") audioContext.resume();
    return;
  }
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  audioContext = new Audio();
  masterGain = audioContext.createGain();
  masterGain.gain.value = muted ? 0 : .6;
  masterGain.connect(audioContext.destination);
  ambienceGain = audioContext.createGain();
  ambienceGain.gain.value = .11;
  ambienceGain.connect(masterGain);
}

function tone(freq, duration, type = "sine", volume = .15, slide = 0, delay = 0) {
  if (!audioContext || muted) return;
  const now = audioContext.currentTime + delay;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), now);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), now + duration);
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + Math.min(.015, duration * .2));
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  osc.connect(gain); gain.connect(masterGain);
  osc.start(now); osc.stop(now + duration + .03);
}

function noise(duration = .15, volume = .1, cutoff = 1000, delay = 0) {
  if (!audioContext || muted) return;
  const length = Math.max(1, (audioContext.sampleRate * duration) | 0);
  const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = audioContext.createBufferSource(); source.buffer = buffer;
  const filter = audioContext.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = cutoff;
  const gain = audioContext.createGain(); gain.gain.value = volume;
  source.connect(filter); filter.connect(gain); gain.connect(masterGain);
  source.start(audioContext.currentTime + delay);
}

function sfx(name) {
  if (!audioContext || muted) return;
  switch (name) {
    case "swing": noise(.12, .13, 1700); tone(180, .1, "sine", .04, 100); break;
    case "miss": noise(.09, .07, 900); break;
    case "hit": noise(.09, .2, 750); tone(105, .1, "square", .09, -45); break;
    case "heavyHit": noise(.18, .3, 580); tone(78, .2, "square", .14, -35); break;
    case "block": tone(1050, .14, "square", .1, -420); noise(.07, .12, 3000); break;
    case "hurt": tone(120, .24, "sawtooth", .13, -65); noise(.14, .13, 450); break;
    case "kill": tone(170, .22, "triangle", .12, -90); noise(.16, .11, 600); break;
    case "coin": tone(880, .08, "square", .07, 280); tone(1320, .1, "sine", .05, 100, .04); break;
    case "pickup": tone(480, .12, "sine", .1, 200); tone(720, .14, "sine", .09, 180, .08); break;
    case "potion": tone(300, .25, "sine", .1, 350); tone(610, .28, "sine", .07, 280, .12); break;
    case "step": noise(.055, .035, 260); break;
    case "dodge": noise(.16, .1, 1200); break;
    case "slam": noise(.34, .35, 300); tone(55, .34, "sine", .25, -20); break;
    case "cast": tone(230, .35, "sine", .1, 460); tone(345, .32, "sine", .06, 500, .05); break;
    case "charge": tone(85, .5, "sawtooth", .16, 110); noise(.3, .1, 700); break;
    case "boss": tone(55, 1.4, "sawtooth", .2, 20); tone(82, 1.2, "square", .09, -18, .15); noise(.8, .16, 400); break;
    case "enrage": tone(70, 1, "sawtooth", .22, 150); noise(.7, .2, 650); break;
    case "bossDown":
      [0, .13, .27, .45].forEach((d, i) => tone([110, 146, 196, 293][i], .7, "triangle", .12, 40, d));
      noise(1.2, .22, 600); break;
    case "level":
      [440, 554, 659, 880].forEach((f, i) => tone(f, .4, "triangle", .1, 25, i * .09)); break;
    case "door": tone(72, .9, "square", .14, 32); noise(.7, .18, 380); break;
    case "key": [660, 880, 1100].forEach((f, i) => tone(f, .35, "sine", .1, 50, i * .09)); break;
    case "chest":
      [220, 330, 440, 660, 880].forEach((f, i) => tone(f, .7, "triangle", .1, 30, i * .11)); break;
    case "deny": tone(105, .18, "square", .08, -15); break;
  }
}

function startAmbience() {
  if (!audioContext) return;
  stopAmbience();
  const roots = [55, 49, 58.3, 43.7, 36.7];
  [1, 1.5, 2.01].forEach((multiple, index) => {
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const filter = audioContext.createBiquadFilter();
    osc.type = index === 0 ? "sine" : "triangle";
    osc.frequency.value = roots[floorIndex] * multiple;
    gain.gain.value = index === 0 ? .35 : .075;
    filter.type = "lowpass"; filter.frequency.value = 280 + floorIndex * 45;
    osc.connect(filter); filter.connect(gain); gain.connect(ambienceGain);
    osc.start(); ambienceNodes.push(osc, gain, filter);
  });
  const lfo = audioContext.createOscillator(), lfoGain = audioContext.createGain();
  lfo.frequency.value = .09 + floorIndex * .015;
  lfoGain.gain.value = .035;
  lfo.connect(lfoGain); lfoGain.connect(ambienceGain.gain); lfo.start();
  ambienceNodes.push(lfo, lfoGain);
}

function stopAmbience() {
  for (const node of ambienceNodes) {
    try { if (node.stop) node.stop(); node.disconnect(); } catch (_) { /* already stopped */ }
  }
  ambienceNodes = [];
}

function toggleMute() {
  muted = !muted;
  if (masterGain && audioContext) masterGain.gain.setTargetAtTime(muted ? 0 : .6, audioContext.currentTime, .03);
  toast(muted ? "Sound silenced" : "Sound restored");
}

function updateTorchLights(force = false) {
  const nearest = torches.map((torch) => ({ torch, d: (torch.x - player.x) ** 2 + (torch.z - player.z) ** 2 }))
    .sort((a, b) => a.d - b.d).slice(0, lightPool.length);
  lightPool.forEach((light, index) => {
    const entry = nearest[index];
    if (!entry) { light.intensity = 0; return; }
    const t = entry.torch;
    light.color.setHex(theme.torch);
    light.distance = 17;
    light.position.set(t.x, t.y, t.z);
    light.userData.torch = t;
  });
  lightTimer = 0;
}

function updateTorches(dt) {
  for (const torch of torches) {
    const pulse = 1 + Math.sin(elapsed * 9 + torch.phase) * .07 + Math.sin(elapsed * 17.3 + torch.phase * 2) * .045;
    torch.flame.scale.set(.9 * torch.scale * pulse, 1.25 * torch.scale * (2 - pulse), 1);
    torch.flame.material.rotation += dt * .3;
  }
  for (const light of lightPool) {
    const torch = light.userData.torch;
    if (!torch) continue;
    const d = distance2D(light.position.x, light.position.z, player.x, player.z);
    const flicker = 1 + Math.sin(elapsed * 11 + torch.phase) * .07 + Math.sin(elapsed * 23.7 + torch.phase) * .04;
    light.intensity = 1.6 * flicker * clamp(1.25 - d / 26, .35, 1);
  }
  lantern.intensity = 1.08 + Math.sin(elapsed * 7.3) * .035;
}

function updateInteraction(dt) {
  interactTarget = null;
  if (!bossActive && !bossDefeated && door.open) {
    const pt = worldToTile(player.x, player.z);
    if (pt.i >= bossRoom.x && pt.i < bossRoom.x + bossRoom.w && pt.j >= bossRoom.y && pt.j < bossRoom.y + bossRoom.h) activateBoss();
  }
  if (!hasKey && keyPickup && !keyPickup.taken) {
    const d = distance2D(player.x, player.z, keyPickup.x, keyPickup.z);
    if (d < 1.15) {
      keyPickup.taken = true; hasKey = true;
      world.remove(keyPickup.mesh); world.remove(keyPickup.light);
      toast("WARDEN KEY ACQUIRED — seek the sealed sanctum", "good");
      setObjective("Open the sealed sanctum · The Warden waits within");
      sfx("key"); score += 350;
    }
  }
  const doorPos = tileToWorld(door.i, door.j);
  const doorDistance = distance2D(player.x, player.z, doorPos.x, doorPos.z);
  if (doorDistance < 2.9 && !door.open) {
    interactTarget = { type: "door", text: hasKey ? "Unseal the Warden's sanctum" : "Sealed — the Warden Key is required" };
  } else if (bossDefeated && chest && !chest.opened) {
    const d = distance2D(player.x, player.z, chest.x, chest.z);
    if (d < 2.6) interactTarget = { type: "chest", text: `Open the great treasure of ${theme.name}` };
  } else if (chest && chest.opened && chest.openTime < 1.3) {
    interactTarget = null;
  }
  if (interactTarget) {
    ui.interact.hidden = false;
    ui.interact.querySelector("span").textContent = interactTarget.text;
  } else ui.interact.hidden = true;
  if (interactPressed) {
    interactPressed = false;
    if (interactTarget) interact();
  }
  if (door.open && door.anim < 1) {
    door.anim = Math.min(1, door.anim + dt * .7);
    door.mesh.position.y = door.anim * 4.4;
    door.mesh.children.forEach((child) => { if (child.material) child.material.transparent = true; });
    door.light.intensity = 1.1 * (1 - door.anim);
    if (door.anim >= 1) door.mesh.visible = false;
  }
  if (keyPickup && !keyPickup.taken) {
    keyPickup.mesh.rotation.y += dt * 1.4;
    keyPickup.mesh.position.y = 1.05 + Math.sin(elapsed * 2.2) * .12;
  }
  if (chest) {
    chest.glow.material.opacity = bossDefeated ? .72 + Math.sin(elapsed * 3) * .15 : .3;
    if (chest.opened) {
      chest.openTime += dt;
      chest.lidPivot.rotation.x = -Math.min(1.9, chest.openTime * 1.5);
      chest.light.intensity = 2.2 + Math.sin(elapsed * 5) * .25;
      chest.glow.material.opacity = Math.max(0, 1 - chest.openTime * .25);
      if (chest.openTime > 1.8 && chest.openTime - dt <= 1.8) completeFloor();
    }
  }
}

function interact() {
  if (interactTarget.type === "door") {
    if (!hasKey) { toast("The seal demands its Warden Key", "bad"); sfx("deny"); return; }
    door.open = true;
    sfx("door"); shake = .35;
    toast("The sanctum opens. Something ancient turns toward you.", "bad");
    setObjective("Cross the threshold · Face the Warden");
  } else if (interactTarget.type === "chest" && bossDefeated) {
    chest.opened = true;
    chest.openTime = .001;
    ui.interact.hidden = true;
    const reward = 500 + floorIndex * 250;
    gold += reward; score += reward * 4;
    player.potions = Math.min(6, player.potions + 1);
    sfx("chest");
    ui.goldFlash.style.opacity = ".9";
    setTimeout(() => { ui.goldFlash.style.opacity = "0"; }, 450);
    toast(`THE IMPOSSIBLE HOARD — ${reward} gold`, "good");
    for (let i = 0; i < 35; i++) {
      setTimeout(() => {
        if (!chest) return;
        spawnPickup(chest.x + rand(-1.8, 1.8), chest.z + rand(-1.2, 1.2), "coin");
      }, i * 35);
    }
  }
}

function completeFloor() {
  if (state !== "playing") return;
  score += Math.max(0, Math.round(6000 - floorTime * 18));
  save.best = Math.max(save.best, score);
  if (floorIndex === MAX_FLOOR - 1) {
    save.victories++; save.best = Math.max(save.best, score); persist();
    state = "victory";
    exitPointerLock();
    ui.hud.hidden = true; ui.victory.hidden = false;
    ui.victoryStats = $("#victory-stats");
    setResultStats($("#victory-stats"), [
      [formatTime(totalTime + floorTime), "TIME"], [score.toLocaleString(), "RENOWN"], [gold.toLocaleString(), "GOLD"],
      [`LV ${player.level}`, "DELVER"], [String(player.kills), "FOES SLAIN"], ["5 / 5", "RELICS"]
    ]);
    sfx("level"); setTimeout(() => sfx("chest"), 400);
    stopAmbience();
    updateAttractStats();
    return;
  }
  state = "floorClear";
  exitPointerLock();
  ui.floorClear.hidden = false;
  $("#floor-clear-title").textContent = `FLOOR ${ROMAN[floorIndex]} CONQUERED`;
  $("#relic-name").textContent = `${theme.relic} — a relic wrested from ${theme.boss}.`;
  setResultStats($("#floor-stats"), [
    [formatTime(floorTime), "FLOOR TIME"], [gold.toLocaleString(), "GOLD"], [`LV ${player.level}`, "DELVER"]
  ]);
  sfx("level");
}

function setResultStats(container, entries) {
  container.textContent = "";
  for (const [value, label] of entries) {
    const cell = document.createElement("div");
    const strong = document.createElement("strong"); strong.textContent = value;
    const span = document.createElement("span"); span.textContent = label;
    cell.append(strong, span); container.appendChild(cell);
  }
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function die() {
  if (state !== "playing") return;
  state = "dead";
  save.best = Math.max(save.best, score);
  persist();
  exitPointerLock();
  ui.death.hidden = false;
  $("#death-message").textContent = bossActive && !bossDefeated
    ? `${theme.boss} adds your name to the silence of ${theme.name}.`
    : `The hungry dark of ${theme.name} claims another delver.`;
  setResultStats($("#death-stats"), [
    [`FLOOR ${ROMAN[floorIndex]}`, "REACHED"], [gold.toLocaleString(), "GOLD"], [`LV ${player.level}`, "DELVER"]
  ]);
  stopAmbience();
  tone(90, 1.8, "sine", .18, -55);
}

function startNewRun() {
  initAudio();
  score = 0; gold = 0; relics = 0; totalTime = 0;
  Object.assign(player, {
    hp: 100, maxHp: 100, stamina: 100, maxStamina: 100, level: 1, xp: 0, nextXp: 55,
    damage: 24, potions: 2, speed: 4.7, kills: 0, dodge: 0, invuln: 0, blocking: false
  });
  beginFloor(0);
}

function beginFloor(index) {
  initAudio();
  buildFloor(index);
  ui.attract.hidden = true; ui.hud.hidden = false;
  ui.pause.hidden = true; ui.floorClear.hidden = true; ui.death.hidden = true; ui.victory.hidden = true;
  state = "playing";
  viewModel.visible = true;
    touchMove.x = touchMove.y = 0;
    touchGuard = false;
  startAmbience();
  if (isTouch) { ui.touch.hidden = false; $("#rotate-hint").hidden = false; setTimeout(() => { $("#rotate-hint").hidden = true; }, 4500); }
  else lockPointer();
  toast(`FLOOR ${ROMAN[index]} — ${theme.name}`, "good");
}

function restartFloor() {
  if (floorSnapshot) {
    gold = floorSnapshot.gold; score = floorSnapshot.score; relics = floorSnapshot.relics;
    Object.assign(player, {
          kills: floorSnapshot.kills,
      level: floorSnapshot.level, xp: floorSnapshot.xp, nextXp: floorSnapshot.nextXp,
      maxHp: floorSnapshot.maxHp, damage: floorSnapshot.damage, potions: floorSnapshot.potions
    });
  }
  player.hp = player.maxHp; player.stamina = player.maxStamina;
  beginFloor(floorIndex);
  toast("The gate remembers you. The floor has been reset.", "good");
}

function returnToTitle() {
  state = "attract";
  stopAmbience();
  exitPointerLock();
  ui.hud.hidden = true; ui.pause.hidden = true; ui.floorClear.hidden = true; ui.death.hidden = true; ui.victory.hidden = true;
  ui.touch.hidden = true; ui.attract.hidden = false;
  viewModel.visible = false;
  updateAttractStats();
}

function togglePause() {
  if (state === "playing") {
    state = "paused";
    exitPointerLock();
    $("#pause-floor").textContent = `Floor ${ROMAN[floorIndex]} · ${theme.name}`;
    ui.pause.hidden = false;
  } else if (state === "paused") {
    ui.pause.hidden = true;
    state = "playing";
    if (!isTouch) lockPointer();
  }
}

function updateHUD() {
  ui.healthFill.style.width = `${clamp(player.hp / player.maxHp * 100, 0, 100)}%`;
  ui.healthText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
  ui.staminaFill.style.width = `${clamp(player.stamina / player.maxStamina * 100, 0, 100)}%`;
  ui.xpFill.style.width = `${clamp(player.xp / player.nextXp * 100, 0, 100)}%`;
  ui.level.textContent = player.level;
  ui.gold.textContent = gold.toLocaleString();
  ui.score.textContent = score.toLocaleString();
  ui.potions.textContent = player.potions;
  ui.relics.textContent = `${relics} / 5`;
  ui.crosshair.classList.toggle("in-range", monsters.some((m) => !m.dead && distance2D(m.x, m.z, player.x, player.z) < 2.8));
  ui.bossFill.style.width = `${boss ? clamp(boss.hp / boss.maxHp * 100, 0, 100) : 0}%`;
}

function revealMap() {
  const pt = worldToTile(player.x, player.z);
  const radius = 4;
  for (let j = pt.j - radius; j <= pt.j + radius; j++) for (let i = pt.i - radius; i <= pt.i + radius; i++) {
    if (inGrid(i, j) && (i - pt.i) ** 2 + (j - pt.j) ** 2 <= radius * radius) explored.add(`${i},${j}`);
  }
}

function drawMinimap() {
  const ctx = ui.minimap.getContext("2d");
  const w = ui.minimap.width, h = ui.minimap.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  const pt = worldToTile(player.x, player.z);
  const scale = 5.1;
  ctx.fillStyle = "rgba(5,7,8,.85)"; ctx.fillRect(-w / 2, -h / 2, w, h);
  for (const key of explored) {
    const [i, j] = key.split(",").map(Number);
    const x = (i - pt.i) * scale, y = (j - pt.j) * scale;
    if (Math.abs(x) > w / 2 + scale || Math.abs(y) > h / 2 + scale) continue;
    ctx.fillStyle = "#555246";
    ctx.fillRect(x - scale / 2, y - scale / 2, scale - .45, scale - .45);
  }
  const marker = (wx, wz, color, size = 4, shape = "circle") => {
    const t = worldToTile(wx, wz);
    const x = (t.i - pt.i) * scale, y = (t.j - pt.j) * scale;
    if (Math.abs(x) > w / 2 - 4 || Math.abs(y) > h / 2 - 4) return;
    ctx.fillStyle = color; ctx.strokeStyle = color;
    if (shape === "diamond") {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-size / 2, -size / 2, size, size); ctx.restore();
    } else { ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.fill(); }
  };
  if (keyPickup && !keyPickup.taken && explored.has(`${keyRoom.cx},${keyRoom.cy}`)) marker(keyPickup.x, keyPickup.z, "#ffd36c", 6, "diamond");
  if (!door.open) {
    const dp = tileToWorld(door.i, door.j);
    marker(dp.x, dp.z, hasKey ? "#89d5a0" : "#c85c56", 6, "diamond");
  }
  if (bossActive && !bossDefeated && boss) marker(boss.x, boss.z, "#ef5c56", 7, "diamond");
  if (bossDefeated && chest && !chest.opened) marker(chest.x, chest.z, "#ffe092", 7, "diamond");
  for (const enemy of monsters) {
    if (enemy.dead) continue;
    if (distance2D(enemy.x, enemy.z, player.x, player.z) < 8 || (bossActive && enemy.alert)) marker(enemy.x, enemy.z, "#b74e4a", 3);
  }
  ctx.rotate(-player.yaw);
  ctx.fillStyle = "#f4dfaa"; ctx.strokeStyle = "#2a2115"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(218,186,120,.2)"; ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 3, 0, Math.PI * 2); ctx.stroke();
}

function dodge() {
  if (state !== "playing" || player.dodgeCooldown > 0 || player.stamina < 25 || player.dodge > 0) return;
  let forward = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + touchMove.y;
  let strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + touchMove.x;
  const length = Math.hypot(forward, strafe);
  if (length > .1) { forward /= length; strafe /= length; }
  else { forward = 1; strafe = 0; }
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  player.dodgeX = -sin * forward + cos * strafe;
  player.dodgeZ = -cos * forward - sin * strafe;
  player.dodge = .32; player.dodgeCooldown = .7; player.invuln = .4;
  player.stamina -= 25;
  sfx("dodge");
}

function drinkPotion() {
  if (state !== "playing") return;
  if (player.potions <= 0) { toast("No crimson vials remain", "bad"); sfx("deny"); return; }
  if (player.hp >= player.maxHp) { toast("Your vigor is already full"); return; }
  player.potions--;
  player.hp = Math.min(player.maxHp, player.hp + player.maxHp * .48);
  player.stamina = player.maxStamina;
  burst(player.x, 1.1, player.z, 0xe35b70, 18, 2.5);
  toast("The crimson vial mends your wounds", "good"); sfx("potion");
}

function lockPointer() {
  if (isTouch || state !== "playing") return;
  try {
    const promise = canvas.requestPointerLock();
    if (promise && promise.catch) promise.catch(() => {});
  } catch (_) { /* The player can click the view to retry. */ }
}
function exitPointerLock() {
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  mouseGuard = false;
}

function onKeyDown(event) {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
  keys[event.code] = true;
  if (event.repeat) return;
  if (event.code === "Escape") {
      if (document.pointerLockElement === canvas) return;
    if (state === "playing" || state === "paused") togglePause();
    return;
  }
  if (event.code === "KeyM") { toggleMute(); return; }
  if (state === "attract" && (event.code === "Enter" || event.code === "Space")) { startNewRun(); return; }
  if (state === "dead" && event.code === "Enter") { restartFloor(); return; }
  if (state === "floorClear" && event.code === "Enter") { totalTime += floorTime; beginFloor(floorIndex + 1); return; }
  if (state === "victory" && event.code === "Enter") { startNewRun(); return; }
  if (state !== "playing") return;
  if (event.code === "Space") dodge();
  if (event.code === "KeyF") drinkPotion();
  if (event.code === "KeyE") interactPressed = true;
}

function onKeyUp(event) { keys[event.code] = false; }

function bindInput() {
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", () => { for (const key of Object.keys(keys)) keys[key] = false; mouseGuard = false; });
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "playing") togglePause(); });
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement !== canvas && state === "playing" && !isTouch) togglePause();
  });
  document.addEventListener("mousemove", (event) => {
    if (document.pointerLockElement !== canvas || state !== "playing") return;
    player.yaw -= event.movementX * .00215;
    player.pitch = clamp(player.pitch - event.movementY * .0019, -1.25, 1.25);
  });
  canvas.addEventListener("mousedown", (event) => {
      if (isTouch || state !== "playing") return;
    if (!isTouch && document.pointerLockElement !== canvas) { lockPointer(); return; }
    if (event.button === 0) { attackQueued = true; initAudio(); }
    if (event.button === 2) mouseGuard = true;
  });
  window.addEventListener("mouseup", (event) => { if (event.button === 2) mouseGuard = false; });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("click", () => { if (state === "playing" && !isTouch && document.pointerLockElement !== canvas) lockPointer(); });

  $("#start-button").addEventListener("click", startNewRun);
  $("#resume-button").addEventListener("click", togglePause);
  $("#restart-floor-button").addEventListener("click", restartFloor);
  $("#quit-button").addEventListener("click", returnToTitle);
  $("#retry-button").addEventListener("click", restartFloor);
  $("#death-quit-button").addEventListener("click", returnToTitle);
  $("#descend-button").addEventListener("click", () => { totalTime += floorTime; beginFloor(floorIndex + 1); });
  $("#new-run-button").addEventListener("click", startNewRun);
  $("#victory-quit-button").addEventListener("click", returnToTitle);

  if (isTouch) bindTouch();
}

function bindTouch() {
  const stick = $("#move-stick"), knob = $("#stick-knob");
  let stickId = null;
  const moveStick = (event) => {
    const rect = stick.getBoundingClientRect();
    let x = event.clientX - (rect.left + rect.width / 2), y = event.clientY - (rect.top + rect.height / 2);
    const d = Math.hypot(x, y), max = rect.width * .33;
    if (d > max) { x = x / d * max; y = y / d * max; }
    touchMove.x = x / max; touchMove.y = -y / max;
    knob.style.transform = `translate(${x}px, ${y}px)`;
  };
  stick.addEventListener("pointerdown", (event) => {
    stickId = event.pointerId; stick.setPointerCapture(event.pointerId); moveStick(event);
  });
  stick.addEventListener("pointermove", (event) => { if (event.pointerId === stickId) moveStick(event); });
  const releaseStick = (event) => {
    if (event.pointerId !== stickId) return;
    stickId = null; touchMove.x = touchMove.y = 0; knob.style.transform = "";
  };
  stick.addEventListener("pointerup", releaseStick); stick.addEventListener("pointercancel", releaseStick);

  canvas.addEventListener("pointerdown", (event) => {
    if (state !== "playing" || lookPointer !== null) return;
    lookPointer = event.pointerId; lastLookX = event.clientX; lastLookY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== lookPointer || state !== "playing") return;
    player.yaw -= (event.clientX - lastLookX) * .006;
    player.pitch = clamp(player.pitch - (event.clientY - lastLookY) * .005, -1.15, 1.15);
    lastLookX = event.clientX; lastLookY = event.clientY;
  });
  const releaseLook = (event) => { if (event.pointerId === lookPointer) lookPointer = null; };
  canvas.addEventListener("pointerup", releaseLook); canvas.addEventListener("pointercancel", releaseLook);

  document.querySelectorAll("[data-touch]").forEach((button) => {
    const action = button.dataset.touch;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault(); initAudio();
      if (action === "attack") attackQueued = true;
      if (action === "guard") touchGuard = true;
      if (action === "dodge") dodge();
      if (action === "potion") drinkPotion();
      if (action === "use") interactPressed = true;
    });
    if (action === "guard") {
      button.addEventListener("pointerup", () => { touchGuard = false; });
      button.addEventListener("pointercancel", () => { touchGuard = false; });
      button.addEventListener("pointerleave", () => { touchGuard = false; });
    }
  });
}

function updateAttractStats() {
  $("#deepest-floor").textContent = String(Math.max(1, save.deepest || 1)).padStart(2, "0");
  $("#best-score").textContent = (save.best || 0).toLocaleString();
  $("#victory-count").textContent = save.victories || 0;
}

function renderAttract(now) {
  const t = now * .001;
  attractRune.rotation.y = t * .32; attractRune.rotation.x = Math.sin(t * .23) * .12;
  attractRune.position.y = 2.7 + Math.sin(t * .8) * .16;
  attractDust.rotation.y = t * .018;
  const angle = t * .075;
  attractCamera.position.set(Math.sin(angle) * 11.5, 3.8 + Math.sin(t * .17) * .6, Math.cos(angle) * 11.5);
  attractCamera.lookAt(0, 2.7, 0);
  renderer.render(attractScene, attractCamera);
}

function update(dt) {
  elapsed += dt;
  floorTime += dt;
  flowTimer -= dt; lightTimer -= dt; mapTimer -= dt;
  if (flowTimer <= 0) { updateFlowField(); flowTimer = .34; }
  if (lightTimer <= 0) { updateTorchLights(); lightTimer = .22; }
  if (mapTimer <= 0) { revealMap(); drawMinimap(); mapTimer = .12; }
  shake = Math.max(0, shake - dt * 1.5);
  updatePlayer(dt);
  updateMonsters(dt);
  updateBoss(dt);
  updateProjectiles(dt);
  updatePickups(dt);
  updateParticles(dt);
  updateTorches(dt);
  updateInteraction(dt);
  updateCamera(dt);
  updateHUD();
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, Math.max(.001, (now - clock.last) / 1000));
  clock.last = now;
  if (state === "attract") {
    renderAttract(now);
    return;
  }
  if (state === "playing") update(dt);
  else {
    elapsed += dt * .4;
    shake = Math.max(0, shake - dt * 1.5);
        updateTorches(dt);
    updateParticles(dt);
    if (boss && boss.mesh && !bossDefeated) boss.core.rotation.y += dt;
    if (chest && chest.opened) updateInteraction(dt);
    updateCamera(dt);
  }
  renderer.render(scene, camera);
}

function boot() {
  if (!window.THREE) {
    $("#start-button").textContent = "3D ENGINE COULD NOT LOAD";
    $("#start-button").disabled = true;
    $(".start-hint").textContent = "Three.js needs a network connection on first load. Reconnect and refresh to enter the dungeon.";
    return;
  }
  try {
    initThree();
  } catch (error) {
    $("#start-button").textContent = "WEBGL IS NOT AVAILABLE";
    $("#start-button").disabled = true;
    $(".start-hint").textContent = "This quest needs a browser with hardware-accelerated WebGL enabled.";
    return;
  }
  bindInput();
  updateAttractStats();
  requestAnimationFrame(frame);
}

boot();