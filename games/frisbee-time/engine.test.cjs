const assert = require("node:assert/strict");
const test = require("node:test");
const Engine = require("./engine.js");

function advance(state, seconds, input) {
  const steps = Math.ceil(seconds * 60);
  for (let index = 0; index < steps; index += 1) Engine.update(state, 1 / 60, input || {});
  return state;
}

function throwAtDog(state) {
  Engine.throwFrisbee(state);
  const frisbee = state.frisbee;
  state.dog.x = frisbee.target.x;
  state.dog.z = frisbee.target.z;
  frisbee.t = frisbee.duration;
  Engine.update(state, 1 / 60, {});
  return frisbee;
}

test("easy starts slower and more forgiving than hard", () => {
  const easy = Engine.startRun("easy", 123);
  const hard = Engine.startRun("hard", 123);
  Engine.throwFrisbee(easy);
  Engine.throwFrisbee(hard);
  assert.ok(easy.frisbee.duration > hard.frisbee.duration);
  assert.ok(easy.frisbee.arc < hard.frisbee.arc);
  assert.ok(Engine.DIFFICULTIES.easy.catchRadius > Engine.DIFFICULTIES.hard.catchRadius);
  assert.ok(Engine.DIFFICULTIES.easy.catchHeight > Engine.DIFFICULTIES.hard.catchHeight);
});

test("a dog under the landing ring catches the frisbee", () => {
  const state = Engine.startRun("easy", 42);
  const frisbee = throwAtDog(state);
  assert.equal(state.catches, 1);
  assert.equal(state.score > 0, true);
  assert.equal(frisbee.status, "caught");
  assert.equal(state.events.some((event) => event.type === "catch"), true);
});

test("a frisbee away from the dog is a miss", () => {
  const state = Engine.startRun("easy", 42);
  Engine.throwFrisbee(state);
  state.dog.x = 10;
  state.dog.z = 10;
  state.frisbee.t = state.frisbee.duration;
  Engine.update(state, 1 / 60, {});
  assert.equal(state.misses, 1);
  assert.equal(state.frisbee.status, "landed");
  assert.equal(state.events.some((event) => event.type === "miss"), true);
});

test("jump is edge triggered and gives the dog vertical motion", () => {
  const state = Engine.startRun("easy", 42);
  Engine.update(state, 1 / 60, { jump: true });
  assert.ok(state.dog.y > 0);
  assert.equal(state.events.some((event) => event.type === "jump"), true);
  const velocity = state.dog.vy;
  Engine.update(state, 1 / 60, { jump: true });
  assert.ok(state.dog.vy < velocity);
  assert.equal(state.events.some((event) => event.type === "jump"), false);
});

test("reaching the catch target finishes with a win", () => {
  const state = Engine.startRun("easy", 42);
  state.catches = Engine.DIFFICULTIES.easy.target - 1;
  throwAtDog(state);
  advance(state, 1);
  assert.equal(state.mode, "results");
  assert.equal(state.result, "win");
});

test("running out of time finishes with a loss", () => {
  const state = Engine.startRun("easy", 42);
  state.timeLeft = 0.01;
  Engine.update(state, 0.02, {});
  assert.equal(state.mode, "results");
  assert.equal(state.result, "lose");
});

test("attract mode keeps its animated scene finite", () => {
  const state = Engine.createAttractState();
  Engine.updateAttract(state, 1 / 60);
  assert.equal(state.mode, "attract");
  assert.ok(Number.isFinite(state.frisbee.position.y));
  assert.ok(Number.isFinite(state.dog.heading));
});
