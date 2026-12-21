/* Synthesised music and effects; nothing to download. */
(function () {
  const DM = window.DM;
  let ac, master, timer, step = 0, mood = "day", muted = false;

  const SCALES = {
    day: { base: 220, notes: [0, 3, 7, 10, 12, 10, 7, 5], beat: 0.36, wave: "triangle" },
    twilight: { base: 196, notes: [0, 7, 8, 7, 3, 2, 3, -2], beat: 0.52, wave: "triangle" },
    night: { base: 146.8, notes: [0, 1, 7, 0, 6, 0, 8, 7], beat: 0.3, wave: "square" },
  };

  function tone(freq, dur, { type = "square", vol = 0.1, slide = 0, delay = 0 } = {}) {
    if (!ac || muted) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur, vol = 0.15, freq = 1800) {
    if (!ac || muted) return;
    const len = Math.ceil(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf;
    f.type = "bandpass";
    f.frequency.value = freq;
    g.gain.value = vol;
    src.connect(f).connect(g).connect(master);
    src.start();
  }

  function tick() {
    const s = SCALES[mood];
    const n = s.notes[(step + Math.floor(step / 16) * 3) % s.notes.length];
    const f = s.base * Math.pow(2, n / 12);
    tone(f * 2, s.beat * 1.6, { type: s.wave, vol: mood === "night" ? 0.018 : 0.045 });
    if (step % 4 === 0) tone(s.base / 2 * (step % 16 >= 8 ? 1.189 : 1), s.beat * 3.8, { type: "triangle", vol: 0.09 });
    if (mood === "night" && step % 2 === 0) noise(0.05, 0.035, 300);
    step++;
    timer = setTimeout(tick, s.beat * 1000);
  }

  const SFX = {
    swing: () => noise(0.14, 0.22, 1400),
    hit: () => { noise(0.1, 0.3, 500); tone(160, 0.1, { slide: -90, vol: 0.12 }); },
    block: () => { tone(900, 0.12, { vol: 0.08, slide: -300 }); noise(0.08, 0.25, 3200); },
    parry: () => { tone(1320, 0.3, { type: "triangle", vol: 0.16 }); tone(1980, 0.35, { type: "triangle", vol: 0.1, delay: 0.04 }); },
    hurt: () => tone(220, 0.25, { type: "sawtooth", slide: -140, vol: 0.14 }),
    coin: () => { tone(1050, 0.07, { vol: 0.05 }); tone(1570, 0.12, { vol: 0.05, delay: 0.06 }); },
    buy: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, { vol: 0.07, delay: i * 0.07 })),
    deny: () => tone(120, 0.18, { vol: 0.08 }),
    talk: () => tone(420 + Math.random() * 140, 0.03, { vol: 0.025 }),
    drink: () => tone(300, 0.35, { type: "sine", slide: 500, vol: 0.18 }),
    die: () => tone(380, 0.45, { type: "sawtooth", slide: -320, vol: 0.09 }),
    roar: () => { tone(90, 0.9, { type: "sawtooth", slide: -40, vol: 0.2 }); noise(0.8, 0.3, 260); },
    bell: () => [0, 0.7, 1.4].forEach((d) => { tone(392, 1.3, { type: "sine", vol: 0.16, delay: d }); tone(1078, 0.8, { type: "sine", vol: 0.04, delay: d }); }),
    fanfare: () => [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, { vol: 0.07, delay: i * 0.13 })),
  };

  DM.audio = {
    start() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.7;
        master.connect(ac.destination);
        tick();
      }
      if (ac.state === "suspended") ac.resume();
    },
    sfx(name) { SFX[name]?.(); },
    mood(m) { mood = SCALES[m] ? m : "twilight"; },
    toggle() { muted = !muted; return muted; },
    stop() { clearTimeout(timer); },
  };
})();
