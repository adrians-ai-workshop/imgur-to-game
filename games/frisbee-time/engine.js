(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FrisbeeEngine = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const OWNER = Object.freeze({ x: 0, y: 1.35, z: -12.4 });
  const ARENA = Object.freeze({ minX: -11, maxX: 11, minZ: -8, maxZ: 11 });
  const DIFFICULTIES = Object.freeze({
    easy: Object.freeze({
      id: "easy", label: "Easy", speed: 5.4, arc: 1.25,
      catchRadius: 1.75, catchHeight: 3.4, spread: 1.1,
      time: 60, target: 5, description: "Slow throws · big catch window"
    }),
    medium: Object.freeze({
      id: "medium", label: "Medium", speed: 7.4, arc: 2.1,
      catchRadius: 1.35, catchHeight: 2.8, spread: 2.0,
      time: 55, target: 6, description: "Higher arcs · less forgiveness"
    }),
    hard: Object.freeze({
      id: "hard", label: "Hard", speed: 9.8, arc: 3.0,
      catchRadius: 1.0, catchHeight: 2.6, spread: 3.0,
      time: 50, target: 7, description: "Fast, wide throws · precise catches"
    })
  });

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function getDifficulty(id) {
    return DIFFICULTIES[id] || DIFFICULTIES.easy;
  }

  function random(state) {
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    return state.seed / 4294967296;
  }

  function range(state, amount) {
    return (random(state) * 2 - 1) * amount;
  }

  function freshDog() {
    return { x: 0, y: 0, z: 4, vx: 0, vz: 0, vy: 0, heading: 0, gait: 0 };
  }

  function createAttractState() {
    return {
      mode: "attract", attractTime: 0, dog: freshDog(),
      frisbee: { status: "flying", position: { ...OWNER }, spin: 0 },
      catches: 0, misses: 0, score: 0, combo: 0, throwNumber: 0,
      timeLeft: 60, message: "", messageTimer: 0, events: []
    };
  }

  function startRun(difficultyId, seed) {
    const difficulty = getDifficulty(difficultyId);
    return {
      mode: "playing", difficulty: difficulty.id, dog: freshDog(),
      frisbee: null, catches: 0, misses: 0, score: 0, combo: 0,
      throwNumber: 0, timeLeft: difficulty.time, result: null,
      message: "GET READY — FOLLOW THE LANDING RING", messageTimer: 1.4,
      throwDelay: 0.8, seed: (seed === undefined ? Date.now() : seed) >>> 0,
      jumpHeld: false, events: []
    };
  }

  function throwFrisbee(state) {
    const difficulty = getDifficulty(state.difficulty);
    const dog = state.dog;
    const target = {
      x: clamp(dog.x + range(state, difficulty.spread), ARENA.minX, ARENA.maxX),
      y: 0.28,
      z: clamp(dog.z + range(state, difficulty.spread), ARENA.minZ, ARENA.maxZ)
    };
    const distance = Math.hypot(target.x - OWNER.x, target.z - OWNER.z);
    state.throwNumber += 1;
    state.throwDelay = 0;
    state.frisbee = {
      status: "flying", start: { ...OWNER }, target,
      position: { ...OWNER }, t: 0,
      duration: clamp(distance / difficulty.speed, 1.65, 4.8),
      arc: difficulty.arc, spin: 0, caughtTimer: 0, landTimer: 0
    };
    state.message = `THROW ${String(state.throwNumber).padStart(2, "0")} — FOLLOW THE RING`;
    state.messageTimer = 1.1;
    state.events.push({ type: "throw" });
    return state.frisbee;
  }

  function finishRun(state, result) {
    state.mode = "results";
    state.result = result;
    state.message = result === "win" ? "FETCH CHAMPION!" : "TIME'S UP — GOOD DOG!";
    state.events.push({ type: result === "win" ? "win" : "lose" });
  }

  function catchFrisbee(state, distance) {
    const difficulty = getDifficulty(state.difficulty);
    const frisbee = state.frisbee;
    const precision = clamp(1 - distance / difficulty.catchRadius, 0, 1);
    const points = 100 + Math.round(precision * 50) + state.combo * 25;
    state.catches += 1;
    state.combo += 1;
    state.score += points;
    frisbee.status = "caught";
    frisbee.caughtTimer = 0.85;
    state.message = state.combo > 1 ? `NICE CATCH! COMBO ×${state.combo}  +${points}` : `NICE CATCH!  +${points}`;
    state.messageTimer = 1.0;
    state.events.push({ type: "catch", points, combo: state.combo });
  }

  function updateDog(state, dt, input) {
    const dog = state.dog;
    const forward = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const side = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let desiredX = side;
    let desiredZ = -forward;
    const length = Math.hypot(desiredX, desiredZ);
    if (length > 1) { desiredX /= length; desiredZ /= length; }
    const speed = 5.8;
    const blend = Math.min(1, dt * 11);
    dog.vx += (desiredX * speed - dog.vx) * blend;
    dog.vz += (desiredZ * speed - dog.vz) * blend;
    if (!length) {
      dog.vx *= Math.max(0, 1 - dt * 8);
      dog.vz *= Math.max(0, 1 - dt * 8);
    }
    dog.x = clamp(dog.x + dog.vx * dt, ARENA.minX, ARENA.maxX);
    dog.z = clamp(dog.z + dog.vz * dt, ARENA.minZ, ARENA.maxZ);
    const moving = Math.hypot(dog.vx, dog.vz);
    if (moving > 0.15) {
      const desiredHeading = Math.atan2(dog.vx, -dog.vz);
      let difference = desiredHeading - dog.heading;
      difference = Math.atan2(Math.sin(difference), Math.cos(difference));
      dog.heading += difference * Math.min(1, dt * 12);
    }
    dog.gait += moving * dt * 2.4;

    if (input.jump && !state.jumpHeld && dog.y <= 0.001 && dog.vy <= 0) {
      dog.vy = 5.8;
      state.events.push({ type: "jump" });
    }
    state.jumpHeld = Boolean(input.jump);
    if (dog.y > 0 || dog.vy > 0) {
      dog.y += dog.vy * dt;
      dog.vy -= 12.5 * dt;
      if (dog.y <= 0) { dog.y = 0; dog.vy = 0; }
    }
  }

  function updateFrisbee(state, dt) {
    const frisbee = state.frisbee;
    const difficulty = getDifficulty(state.difficulty);
    if (!frisbee) return;

    if (frisbee.status === "flying") {
      frisbee.t += dt;
      const u = clamp(frisbee.t / frisbee.duration, 0, 1);
      frisbee.position.x = frisbee.start.x + (frisbee.target.x - frisbee.start.x) * u;
      frisbee.position.z = frisbee.start.z + (frisbee.target.z - frisbee.start.z) * u;
      frisbee.position.y = frisbee.start.y + (frisbee.target.y - frisbee.start.y) * u
        + 4 * frisbee.arc * u * (1 - u);
      frisbee.spin += dt * 13;

      const dog = state.dog;
      const distance = Math.hypot(frisbee.position.x - dog.x, frisbee.position.z - dog.z);
      const withinReach = frisbee.position.y >= 0.2
        && frisbee.position.y <= difficulty.catchHeight + dog.y;
      if (distance <= difficulty.catchRadius && withinReach) {
        catchFrisbee(state, distance);
        return;
      }
      if (u >= 1) {
        frisbee.status = "landed";
        frisbee.landTimer = 1.0;
        frisbee.position = { ...frisbee.target };
        state.misses += 1;
        state.combo = 0;
        state.message = "MISSED! GET UNDER THE NEXT ONE";
        state.messageTimer = 1.0;
        state.events.push({ type: "miss" });
      }
    } else if (frisbee.status === "landed") {
      frisbee.landTimer -= dt;
      frisbee.position.y = frisbee.target.y + Math.abs(Math.sin(frisbee.landTimer * 12)) * frisbee.landTimer * 0.35;
      if (frisbee.landTimer <= 0) {
        state.frisbee = null;
        state.throwDelay = 0.35;
      }
    } else if (frisbee.status === "caught") {
      frisbee.caughtTimer -= dt;
      frisbee.position.x = state.dog.x;
      frisbee.position.z = state.dog.z - 0.8;
      frisbee.position.y = 1.0 + state.dog.y;
      frisbee.spin += dt * 5;
      if (frisbee.caughtTimer <= 0) {
        if (state.catches >= difficulty.target) finishRun(state, "win");
        else { state.frisbee = null; state.throwDelay = 0.45; }
      }
    }
  }

  function update(state, dt, input) {
    if (state.mode !== "playing") return state;
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    input = input || {};
    state.events = [];
    updateDog(state, dt, input);
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) { finishRun(state, "lose"); return state; }

    if (state.messageTimer > 0) {
      state.messageTimer -= dt;
      if (state.messageTimer <= 0) state.message = "";
    }
    if (state.throwDelay > 0) {
      state.throwDelay -= dt;
      if (state.throwDelay <= 0) throwFrisbee(state);
    } else {
      updateFrisbee(state, dt);
    }
    return state;
  }

  function updateAttract(state, dt) {
    state.attractTime += clamp(dt, 0, 0.05);
    const time = state.attractTime;
    const cycle = 5.2;
    const u = (time % cycle) / cycle;
    const dog = state.dog;
    dog.x = 0;
    dog.z = 2;
    dog.y = u > 0.68 && u < 0.88 ? Math.sin((u - 0.68) / 0.2 * Math.PI) * 0.85 : 0;
    dog.gait = time * 2;
    const target = { x: 0, y: 0.28, z: 2 };
    const flightU = clamp(u / 0.82, 0, 1);
    const position = {
      x: OWNER.x + (target.x - OWNER.x) * flightU,
      z: OWNER.z + (target.z - OWNER.z) * flightU,
      y: OWNER.y + (target.y - OWNER.y) * flightU + 4 * 1.5 * flightU * (1 - flightU)
    };
    if (u >= 0.82) { position.x = target.x; position.z = target.z; position.y = target.y; }
    state.frisbee = { status: u < 0.82 ? "flying" : "landed", position, spin: time * 8 };
    dog.heading = Math.atan2(position.x - dog.x, -(position.z - dog.z));
    return state;
  }

  return {
    OWNER, ARENA, DIFFICULTIES, getDifficulty, clamp,
    createAttractState, startRun, throwFrisbee, update, updateAttract
  };
});
