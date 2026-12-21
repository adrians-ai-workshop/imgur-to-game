// Headless smoke test: stub browser APIs, load game.js, run frames, simulate input.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function makeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(t, prop) {
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => grad;
      if (prop === "canvas") return {};
      return typeof t[prop] !== "undefined" ? t[prop] : () => {};
    },
    set(t, prop, v) { t[prop] = v; return true; }
  });
}

function makeEl(id) {
  return {
    id,
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    addEventListener() {},
    style: {},
    innerHTML: "",
    textContent: "",
    hidden: false,
    getContext: () => makeCtx()
  };
}

const elements = {};
const sandbox = {
  console,
  document: {
    getElementById: (id) => (elements[id] ||= makeEl(id)),
    addEventListener() {},
    hidden: false
  },
  window: {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    addEventListener() {},
    AudioContext: undefined
  },
  localStorage: { getItem: () => null, setItem() {} },
  performance: { now: () => Date.now() },
  requestAnimationFrame: () => {},
  Math, JSON, Number, String, Object, Array, Proxy
};
sandbox.window.AudioContext = undefined;
vm.createContext(sandbox);

const code = fs.readFileSync(path.join(__dirname, "game.js"), "utf8");
const rendererCode = fs.readFileSync(path.join(__dirname, "renderer.js"), "utf8");
vm.runInContext(code, sandbox);
vm.runInContext(rendererCode, sandbox);

// Drive the internals: simulate ~30s of frames across all states.
vm.runInContext(`
  // attract mode frames
  for (let i = 0; i < 600; i += 1) update(1 / 60);
  if (!(game.z > 0)) throw new Error("attract mode did not advance world");
  if (!entities.length) throw new Error("no entities spawned");

  // start a run
  startGame();
  if (game.state !== 1) throw new Error("startGame did not enter PLAYING");

  // play 60s with steering inputs and collisions exercised
  game.invuln = 1e6; // stay alive through the scripted free-flight
  keys["arrowleft"] = true;
  for (let i = 0; i < 900; i += 1) update(1 / 60);
  keys["arrowleft"] = false;
  keys["arrowright"] = true;
  keys["arrowup"] = true;
  for (let i = 0; i < 900; i += 1) update(1 / 60);
  keys["arrowright"] = false;
  keys["arrowup"] = false;
  for (let i = 0; i < 1800; i += 1) update(1 / 60);

  // force damage path
  game.invuln = 0;
  damage();
  if (game.hearts !== 2) throw new Error("damage did not remove a heart");
  if (!(game.speed < game.baseSpeed)) throw new Error("damage did not bleed speed");

  // energy model: diving should build speed, climbing should shed it
  startGame();
  game.invuln = 1e6;
  keys["arrowdown"] = true;
  for (let i = 0; i < 600; i += 1) update(1 / 60);
  keys["arrowdown"] = false;
  const diveSpeed = game.speed;
  if (!(diveSpeed > game.baseSpeed)) throw new Error("dive did not accelerate past cruise speed");
  keys["arrowup"] = true;
  for (let i = 0; i < 900; i += 1) update(1 / 60);
  keys["arrowup"] = false;
  if (!(game.speed < diveSpeed)) throw new Error("climb did not shed speed");

  // boost: drains meter and pushes past dive speed
  const beforeBoost = { boost: game.boost, speed: game.speed };
  keys["shift"] = true;
  for (let i = 0; i < 240; i += 1) update(1 / 60);
  keys["shift"] = false;
  if (!(game.boost < beforeBoost.boost)) throw new Error("boost did not drain meter");
  if (game.speed < beforeBoost.speed) throw new Error("boost did not increase speed");

  // tree course: riding the racing line scores style and refuels boost
  startGame();
  entities.length = 0;
  courseTrees.length = 0;
  nextSpawnZ = 1e9;
  nextBirdZ = 1e9; // freeze spawns for the controlled tests
  game.boost = 0.5;
  for (let i = 0; i < 120; i += 1) {
    if (i % 6 === 0) player.x = courseCenter(game.z); // hold the line
    update(1 / 60);
  }
  if (!game.onLine) throw new Error("line-riding not detected on the course line");
  if (!(game.boost > 0.6)) throw new Error("line-riding did not refuel boost");
  if (!(game.score > 0)) throw new Error("line-riding did not score style points");

  // needle shave: pass a course tree narrowly for the bonus
  const scoreBeforeShave = game.score;
  courseTrees.push({ z: game.z + 3, lane: player.x + 0.25, h: 4, variety: 0, seed: 1, hit: false });
  for (let i = 0; i < 90; i += 1) update(1 / 60);
  if (!(game.score >= scoreBeforeShave + 25)) throw new Error("needle shave did not award bonus");

  // tree impact: a solid hit costs HP and shoves the player sideways
  game.invuln = 0;
  const heartsBeforeHit = game.hearts;
  player.vx = 0;
  courseTrees.push({ z: game.z + 3, lane: player.x, h: 4, variety: 1, seed: 2, hit: false });
  for (let i = 0; i < 60; i += 1) update(1 / 60);
  if (game.hearts !== heartsBeforeHit - 1) throw new Error("tree impact did not cost HP");
  if (player.vx === 0) throw new Error("tree impact did not shove the player");

  // bird homing: nearby flocks bend toward the player
  startGame();
  entities.length = 0;
  courseTrees.length = 0;
  nextSpawnZ = 1e9;
  nextBirdZ = 1e9;
  entities.push({ kind: "birds", z: game.z + 30, lane: player.x + 0.5, taken: false, phase: 0, drift: 0, homing: 0.5 });
  const gapBefore = entities[0].lane - player.x;
  for (let i = 0; i < 30; i += 1) update(1 / 60);
  if (!(entities[0].lane - player.x < gapBefore - 0.1)) throw new Error("bird did not home toward player");

  // fatal hit triggers a plummet, then game over after the fall
  startGame();
  game.invuln = 0;
  game.hearts = 1;
  damage(0);
  if (!game.plummeting) throw new Error("fatal hit did not start the plummet");
  if (game.state !== 1) throw new Error("game over should wait until the player lands");
  for (let i = 0; i < 150; i += 1) update(1 / 60);
  if (game.state !== 2) throw new Error("plummet did not end the run");

  // phase machine: trees -> open sky -> trees, HP refilled, cycle escalates
  startGame();
  game.invuln = 1e6;
  game.hearts = 1;
  game.z = game.phaseStartZ + PHASE_LEN + 2;
  update(1 / 60);
  if (game.phase !== 1) throw new Error("did not transition to open sky");
  if (game.hearts !== 3) throw new Error("HP not refilled at phase transition");
  for (let i = 0; i < 240; i += 1) update(1 / 60); // open-sky frames
  if (!(game.forestFade < 0.6)) throw new Error("forest walls did not recede in open sky");
  if (!entities.some((e) => e.kind === "ring")) throw new Error("no rings spawned in open sky");
  game.hearts = 1;
  game.z = game.phaseStartZ + PHASE_LEN + 2;
  update(1 / 60);
  if (game.phase !== 0) throw new Error("did not transition back to the tree course");
  if (game.cycle !== 1) throw new Error("cycle did not increment");
  if (game.hearts !== 3) throw new Error("HP not refilled at cycle start");
  if (!(game.baseSpeed > 40)) throw new Error("speed did not escalate with the cycle");
  for (let i = 0; i < 240; i += 1) update(1 / 60); // tree course frames
  if (game.forestFade < 0.6) throw new Error("forest did not return for the tree course");
  if (!courseTrees.length) throw new Error("no slalom trees spawned on the tree course");

  // restart and pause paths
  startGame();
  togglePause();
  if (game.state !== 3) throw new Error("pause failed");
  for (let i = 0; i < 60; i += 1) update(1 / 60); // paused frames must not throw
  togglePause();

  // render every draw path at least once
  render();
  W = 390; H = 844; // portrait phone resize
  render();

  // projection sanity: ground below camera must project below the horizon,
  // overhead canopy above it
  W = 1280; H = 720;
  player.y = 0.45;
  game.fov = 1;
  const groundNear = project(0, 0, 6);
  const overhead = project(0, 1.05, 6);
  const hy = H * 0.4;
  if (!(groundNear.y > hy)) throw new Error("near ground projected above horizon");
  if (!(overhead.y < groundNear.y)) throw new Error("overhead did not project above ground");
  const farGround = project(0, 0, 200);
  if (Math.abs(farGround.y - hy) > 12) throw new Error("far ground did not converge to horizon");

  // every tree variety must render cleanly (light + dark variants)
  for (let v = 0; v < 3; v += 1) {
    for (const dk of [false, true]) {
      drawTree(200, 500, 120, 42 + v, dk, v);
      drawTree(600, 500, 240, 77 + v, dk, v);
    }
  }

  console.log("score:", game.score, "hearts:", game.hearts, "entities:", entities.length, "cycle:", game.cycle);
  console.log("SMOKE TEST PASSED");
`, sandbox);