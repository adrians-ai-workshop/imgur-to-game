const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const Engine = require("./engine.js");

function createContext() {
  const gradient = { addColorStop() {} };
  const calls = { fill: 0, stroke: 0, ellipse: 0 };
  const context = {
    calls,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    setTransform() {}, fillRect() {}, save() {}, restore() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    arc() {}, ellipse() { calls.ellipse += 1; },
    fill() { calls.fill += 1; }, stroke() { calls.stroke += 1; }
  };
  return context;
}

function loadRenderer(context) {
  const filename = path.join(__dirname, "renderer.js");
  const window = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1
  };
  vm.runInNewContext(fs.readFileSync(filename, "utf8"), { window, console, Math, Map });
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context
  };
  return window.FrisbeeRenderer.create(canvas);
}

test("renderer draws an animated attract scene without external assets", () => {
  const context = createContext();
  const renderer = loadRenderer(context);
  const state = Engine.createAttractState();
  Engine.updateAttract(state, 1 / 60);
  renderer.render(state, 1, true, 1 / 60);
  assert.ok(context.calls.fill > 100);
  assert.ok(context.calls.ellipse > 0);
  assert.equal(renderer.canvas.width, 1280);
  assert.equal(renderer.canvas.height, 720);
});

test("renderer draws a third-person play scene and catch particles", () => {
  const context = createContext();
  const renderer = loadRenderer(context);
  const state = Engine.startRun("easy", 42);
  Engine.throwFrisbee(state);
  state.dog.x = state.frisbee.target.x;
  state.dog.z = state.frisbee.target.z;
  state.frisbee.t = state.frisbee.duration;
  Engine.update(state, 1 / 60, {});
  renderer.burst(state.frisbee.position, "#ffd166");
  renderer.render(state, 2, false, 1 / 60);
  assert.ok(context.calls.fill > 100);
  assert.equal(renderer.particles.length, 20);
});

test("page references only local game scripts and styles", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  for (const file of ["engine.js", "renderer.js", "game.js", "style.css"]) {
    assert.ok(html.includes(file), `index.html should reference ${file}`);
    assert.ok(fs.existsSync(path.join(__dirname, file)), `${file} should exist`);
  }
  assert.ok(!html.includes("__GAME_NEXT__"));
  assert.ok(!html.includes("__ENGINE_NEXT__"));
});
