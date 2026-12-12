// audio.js - layered WebAudio: engine, wind, scrape, SFX and an original
// 132 BPM electronic racing loop. Everything is created lazily after the
// first user gesture; no per-frame node allocation.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.musicOn = true;
    this._step = 0;
    this._nextTime = 0;
    this._timer = 0;
  }

  ensure() {
    if (this.ready) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicOn ? 0.2 : 0;
    this.musicBus.connect(this.master);

    const nbuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = nbuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nbuf;

    // Engine: saw + sub square through a throttle-driven lowpass.
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = "lowpass"; this.engFilter.frequency.value = 800;
    this.engOsc1 = ctx.createOscillator(); this.engOsc1.type = "sawtooth"; this.engOsc1.frequency.value = 60;
    this.engOsc2 = ctx.createOscillator(); this.engOsc2.type = "square"; this.engOsc2.frequency.value = 30;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    this.engOsc1.connect(this.engFilter);
    this.engOsc2.connect(g2); g2.connect(this.engFilter);
    this.engFilter.connect(this.engGain); this.engGain.connect(this.sfxBus);
    this.engOsc1.start(); this.engOsc2.start();

    // Wind noise.
    this.windSrc = ctx.createBufferSource(); this.windSrc.buffer = nbuf; this.windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass"; this.windFilter.frequency.value = 700; this.windFilter.Q.value = 0.5;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxBus);
    this.windSrc.start();

    // Wall scrape noise.
    this.scrapeSrc = ctx.createBufferSource(); this.scrapeSrc.buffer = nbuf; this.scrapeSrc.loop = true;
    this.scrapeFilter = ctx.createBiquadFilter();
    this.scrapeFilter.type = "bandpass"; this.scrapeFilter.frequency.value = 2600; this.scrapeFilter.Q.value = 1.4;
    this.scrapeGain = ctx.createGain(); this.scrapeGain.gain.value = 0;
    this.scrapeSrc.connect(this.scrapeFilter); this.scrapeFilter.connect(this.scrapeGain);
    this.scrapeGain.connect(this.sfxBus);
    this.scrapeSrc.start();

    this.ready = true;
    this._nextTime = ctx.currentTime + 0.1;
    this._timer = setInterval(() => this._schedule(), 30);
  }

  setEngine(speedN, throttle, boosting, gearFrac) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const f = 55 + 155 * gearFrac + 55 * speedN + (boosting ? 45 : 0);
    this.engOsc1.frequency.setTargetAtTime(f, t, 0.05);
    this.engOsc2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(500 + 2600 * throttle + 900 * speedN, t, 0.08);
    this.engGain.gain.setTargetAtTime(0.05 + 0.1 * throttle + 0.05 * speedN + (boosting ? 0.05 : 0), t, 0.06);
    this.windGain.gain.setTargetAtTime(0.12 * speedN * speedN, t, 0.1);
    this.windFilter.frequency.setTargetAtTime(500 + 900 * speedN, t, 0.1);
  }

  engineOff() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(0, t, 0.08);
    this.windGain.gain.setTargetAtTime(0, t, 0.08);
    this.scrapeGain.gain.setTargetAtTime(0, t, 0.05);
  }

  setScrape(on) {
    if (!this.ready) return;
    this.scrapeGain.gain.setTargetAtTime(on ? 0.16 : 0, this.ctx.currentTime, 0.03);
  }

  _env(node, t, a, peak, dur) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.linearRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  beep(freq, dur = 0.16, gain = 0.3, type = "sine") {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = this.ctx.createGain();
    this._env(g, t, 0.01, gain, dur);
    o.connect(g); g.connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  crash(intensity = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = "lowpass";
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(220, t + 0.25);
    const g = this.ctx.createGain();
    this._env(g, t, 0.005, 0.4 * intensity, 0.3);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t); src.stop(t + 0.35);
  }

  shiftBlip() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 2400;
    const g = this.ctx.createGain();
    this._env(g, t, 0.005, 0.12, 0.06);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t); src.stop(t + 0.1);
  }
  // ---- Original music: 4-bar loop in A minor (Am F C G), 132 BPM ----
  _schedule() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const spb = 60 / 132 / 4; // sixteenth note
    while (this._nextTime < ctx.currentTime + 0.12) {
      this._note(this._nextTime, this._step, spb);
      this._nextTime += spb;
      this._step++;
    }
  }

  _note(t, step, spb) {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const roots = [55, 43.65, 65.41, 49]; // A1 F1 C2 G1
    const root = roots[bar];
    const chord = bar === 0 ? [0, 3, 7, 12] : [0, 4, 7, 12];
    // Kick on quarters.
    if (s % 4 === 0) {
      const o = this.ctx.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
      const g = this.ctx.createGain();
      this._env(g, t, 0.004, 0.55, 0.16);
      o.connect(g); g.connect(this.musicBus);
      o.start(t); o.stop(t + 0.2);
    }
    // Snare on 2 and 4.
    if (s === 4 || s === 12) {
      const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1900; f.Q.value = 0.8;
      const g = this.ctx.createGain();
      this._env(g, t, 0.004, 0.3, 0.11);
      src.connect(f); f.connect(g); g.connect(this.musicBus);
      src.start(t); src.stop(t + 0.15);
    }
    // Hats on off-beats.
    if (s % 2 === 1) {
      const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 7200;
      const g = this.ctx.createGain();
      this._env(g, t, 0.002, 0.1, 0.04);
      src.connect(f); f.connect(g); g.connect(this.musicBus);
      src.start(t); src.stop(t + 0.06);
    }
    // Bass on eighths with an octave push.
    if (s % 2 === 0) {
      const o = this.ctx.createOscillator(); o.type = "square";
      o.frequency.value = s === 6 || s === 14 ? root * 2 : root;
      const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
      const g = this.ctx.createGain();
      this._env(g, t, 0.008, 0.3, spb * 1.7);
      o.connect(f); f.connect(g); g.connect(this.musicBus);
      o.start(t); o.stop(t + spb * 2);
    }
    // Arpeggio lead on sixteenths.
    const seq = [0, 1, 2, 3, 2, 1, 3, 2];
    const semi = chord[seq[s % 8]];
    const o = this.ctx.createOscillator(); o.type = "sawtooth";
    o.frequency.value = root * 4 * Math.pow(2, semi / 12);
    const f = this.ctx.createBiquadFilter(); f.type = "lowpass";
    f.frequency.setValueAtTime(2600, t);
    f.frequency.exponentialRampToValueAtTime(700, t + spb);
    const g = this.ctx.createGain();
    this._env(g, t, 0.006, 0.14, spb * 0.95);
    o.connect(f); f.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + spb * 1.2);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ready) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  toggleMusic() {
    this.musicOn = !this.musicOn;
    if (this.ready) this.musicBus.gain.setTargetAtTime(this.musicOn ? 0.2 : 0, this.ctx.currentTime, 0.03);
    return this.musicOn;
  }
}