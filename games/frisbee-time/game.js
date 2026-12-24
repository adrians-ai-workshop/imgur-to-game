(function () {
  "use strict";

  const Engine = window.FrisbeeEngine;
  const Renderer = window.FrisbeeRenderer;
  const byId = (id) => document.getElementById(id);
  const shell = byId("game");
  const canvas = byId("scene");
  const attractScreen = byId("attract-screen");
  const playScreen = byId("play-screen");
  const pauseScreen = byId("pause-screen");
  const resultsScreen = byId("results-screen");
  const touchControls = byId("touch-controls");
  const joystick = byId("joystick");
  const joystickKnob = byId("joystick-knob");
  const jumpButton = byId("jump-button");
  const difficultyButtons = Array.from(document.querySelectorAll("[data-difficulty]"));
  const keys = Object.create(null);
  const input = { forward: false, back: false, left: false, right: false, jump: false };
  let renderer;
  let state = null;
  let mode = "attract";
  let selectedDifficulty = "easy";
  let lastFrame = performance.now();
  let muted = false;
  let audioContext = null;
  let bestCombo = 0;
  let touchJump = false;
  let touchX = 0;
  let touchY = 0;
  let joystickPointer = null;

  function showError(error) {
    const element = byId("error-message");
    element.hidden = false;
    element.textContent = `Frisbee Time could not start: ${error.message || error}`;
    console.error(error);
  }

  try {
    if (!Engine || !Renderer) throw new Error("Game scripts did not load.");
    renderer = Renderer.create(canvas);
    state = Engine.createAttractState();
  } catch (error) {
    showError(error);
    return;
  }

  function isTouchDevice() {
    return window.matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 0 && window.innerWidth < 800);
  }

  function syncInput() {
    input.forward = Boolean(keys.KeyW || keys.ArrowUp || touchY < -0.22);
    input.back = Boolean(keys.KeyS || keys.ArrowDown || touchY > 0.22);
    input.left = Boolean(keys.KeyA || keys.ArrowLeft || touchX < -0.22);
    input.right = Boolean(keys.KeyD || keys.ArrowRight || touchX > 0.22);
    input.jump = Boolean(keys.Space || touchJump);
  }

  function clearInput() {
    Object.keys(keys).forEach((key) => { keys[key] = false; });
    touchJump = false;
    touchX = 0;
    touchY = 0;
    joystickKnob.style.transform = "translate(-50%,-50%)";
    syncInput();
  }

  function setMode(nextMode) {
    mode = nextMode;
    shell.dataset.mode = nextMode;
    attractScreen.hidden = nextMode !== "attract";
    playScreen.hidden = nextMode !== "playing";
    pauseScreen.hidden = nextMode !== "paused";
    resultsScreen.hidden = nextMode !== "results";
    touchControls.hidden = !(nextMode === "playing" && isTouchDevice());
    if (nextMode !== "playing") clearInput();
    updateHud();
  }

  function updateHud() {
    const difficulty = Engine.getDifficulty(state.difficulty || selectedDifficulty);
    byId("hud-catches").textContent = `${state.catches} / ${difficulty.target}`;
    byId("hud-throw").textContent = String(Math.max(1, state.throwNumber)).padStart(2, "0");
    byId("hud-score").textContent = String(state.score).padStart(4, "0");
    byId("hud-time").textContent = String(Math.ceil(state.timeLeft || 0)).padStart(2, "0");
    byId("level-chip").textContent = `${difficulty.label.toUpperCase()} MODE`;
    byId("game-message").textContent = state.message || "";
  }

  function selectDifficulty(id) {
    if (!Engine.DIFFICULTIES[id]) return;
    selectedDifficulty = id;
    difficultyButtons.forEach((button) => {
      const selected = button.dataset.difficulty === id;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function ensureAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioContext) audioContext = new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  }

  function tone(frequency, duration, type, volume) {
    if (muted || !audioContext) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
    gain.gain.setValueAtTime(volume || 0.045, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  }

  function startGame() {
    ensureAudio();
    state = Engine.startRun(selectedDifficulty, (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
    bestCombo = 0;
    clearInput();
    setMode("playing");
    tone(440, 0.12, "triangle", 0.035);
  }

  function returnToAttract() {
    state = Engine.createAttractState();
    clearInput();
    setMode("attract");
  }

  function togglePause() {
    if (mode === "playing") setMode("paused");
    else if (mode === "paused") setMode("playing");
  }

  function showResults() {
    const won = state.result === "win";
    byId("results-kicker").textContent = won ? "FETCH CHAMPION" : "RUN COMPLETE";
    byId("results-title").innerHTML = won ? "GOOD DOG<span>.</span>" : "TIME’S UP<span>.</span>";
    byId("results-copy").textContent = won
      ? `You caught every throw on ${Engine.getDifficulty(state.difficulty).label} mode. Immediate frisbee time, achieved.`
      : "The park is still full of possibilities. Try again and follow the landing ring.";
    byId("result-catches").textContent = String(state.catches);
    byId("result-score").textContent = String(state.score);
    byId("result-combo").textContent = String(bestCombo);
    setMode("results");
  }

  function handleEvents(events) {
    events.forEach((event) => {
      if (event.type === "catch") {
        bestCombo = Math.max(bestCombo, event.combo);
        if (state.frisbee) renderer.burst(state.frisbee.position, "#ffd166");
        tone(660, 0.16, "triangle", 0.05);
        tone(990, 0.22, "sine", 0.025);
      } else if (event.type === "miss") {
        tone(180, 0.2, "sawtooth", 0.025);
      } else if (event.type === "throw") {
        tone(330, 0.1, "sine", 0.025);
      } else if (event.type === "jump") {
        tone(520, 0.1, "triangle", 0.025);
      } else if (event.type === "win") {
        tone(523, 0.25, "triangle", 0.05);
        tone(659, 0.3, "triangle", 0.04);
        tone(784, 0.45, "sine", 0.04);
      } else if (event.type === "lose") {
        tone(220, 0.35, "sine", 0.035);
      }
    });
  }

  function toggleMute() {
    muted = !muted;
    const button = byId("mute-button");
    button.textContent = muted ? "×" : "♪";
    button.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
    if (!muted) { ensureAudio(); tone(440, 0.08, "sine", 0.025); }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      byId("fullscreen-button").textContent = "!";
    }
  }

  byId("start-button").addEventListener("click", startGame);
  byId("pause-button").addEventListener("click", togglePause);
  byId("resume-button").addEventListener("click", togglePause);
  byId("restart-button").addEventListener("click", startGame);
  byId("play-again-button").addEventListener("click", startGame);
  byId("quit-button").addEventListener("click", returnToAttract);
  byId("change-button").addEventListener("click", returnToAttract);
  byId("mute-button").addEventListener("click", toggleMute);
  byId("fullscreen-button").addEventListener("click", toggleFullscreen);
  difficultyButtons.forEach((button) => button.addEventListener("click", () => selectDifficulty(button.dataset.difficulty)));

  window.addEventListener("keydown", (event) => {
    const gameKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];
    if (gameKeys.includes(event.code) && mode === "playing") event.preventDefault();
    if (event.code === "Enter" && mode === "attract" && event.target.tagName !== "BUTTON") {
      event.preventDefault();
      startGame();
      return;
    }
    if (mode === "attract" && ["Digit1", "Digit2", "Digit3"].includes(event.code)) {
      selectDifficulty(["easy", "medium", "hard"][Number(event.code.slice(-1)) - 1]);
      return;
    }
    if ((event.code === "KeyP" || event.code === "Escape") && (mode === "playing" || mode === "paused")) {
      event.preventDefault();
      togglePause();
      return;
    }
    if (event.code === "KeyR" && (mode === "playing" || mode === "paused")) {
      startGame();
      return;
    }
    if (event.code === "KeyM") { toggleMute(); return; }
    if (event.code === "KeyF") { toggleFullscreen(); return; }
    keys[event.code] = true;
    syncInput();
  });

  window.addEventListener("keyup", (event) => {
    keys[event.code] = false;
    syncInput();
  });

  window.addEventListener("resize", () => {
    renderer.resize();
    touchControls.hidden = !(mode === "playing" && isTouchDevice());
  });
  document.addEventListener("fullscreenchange", () => {
    byId("fullscreen-button").textContent = "⛶";
    byId("fullscreen-button").setAttribute("aria-label", document.fullscreenElement ? "Exit fullscreen" : "Enter fullscreen");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && mode === "playing") setMode("paused");
  });

  function moveJoystick(event) {
    const rect = joystick.getBoundingClientRect();
    let x = (event.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.34);
    let y = (event.clientY - (rect.top + rect.height / 2)) / (rect.height * 0.34);
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    touchX = x;
    touchY = y;
    joystickKnob.style.transform = `translate(calc(-50% + ${x * 30}px), calc(-50% + ${y * 30}px))`;
    syncInput();
  }

  joystick.addEventListener("pointerdown", (event) => {
    joystickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    moveJoystick(event);
    event.preventDefault();
  });
  joystick.addEventListener("pointermove", (event) => {
    if (event.pointerId === joystickPointer) moveJoystick(event);
  });
  function releaseJoystick(event) {
    if (event.pointerId !== joystickPointer) return;
    joystickPointer = null;
    touchX = 0;
    touchY = 0;
    joystickKnob.style.transform = "translate(-50%,-50%)";
    syncInput();
  }
  joystick.addEventListener("pointerup", releaseJoystick);
  joystick.addEventListener("pointercancel", releaseJoystick);
  jumpButton.addEventListener("pointerdown", (event) => {
    touchJump = true;
    syncInput();
    event.preventDefault();
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((name) => jumpButton.addEventListener(name, () => {
    touchJump = false;
    syncInput();
  }));

  function frame(timestamp) {
    const dt = Math.min(Math.max((timestamp - lastFrame) / 1000, 0), 0.05);
    lastFrame = timestamp;
    if (mode === "attract") {
      Engine.updateAttract(state, dt);
    } else if (mode === "playing") {
      Engine.update(state, dt, input);
      handleEvents(state.events);
      if (state.mode === "results") showResults();
    }
    renderer.render(state, timestamp / 1000, mode === "attract", dt);
    updateHud();
    requestAnimationFrame(frame);
  }

  selectDifficulty(selectedDifficulty);
  setMode("attract");
  requestAnimationFrame(frame);
})();
