// Original Web Audio synth: engine, wind, drafting, boost, countdown, music.
// AudioContext is created/resumed only from a user gesture.
export class GameAudio {
  constructor() {
    this.ctx = null; this.master = null; this.musicGain = null;
    this.muted = false; this.musicOn = true;
    this.engineOsc = null; this.engineOsc2 = null; this.engineGain = null; this.windGain = null;
    this.musicTimer = null; this.step = 0; this.nextNote = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.32; this.musicGain.connect(this.master);
    // engine: two detuned saws through a lowpass
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 2;
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 60;
    this.engineOsc2 = this.ctx.createOscillator(); this.engineOsc2.type = 'square'; this.engineOsc2.frequency.value = 30;
    this.engineOsc.connect(lp); this.engineOsc2.connect(lp); lp.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // wind: looped filtered noise
    const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master); src.start();
    this.startMusic();
  }
  setEngine(rpm01, throttle, boost, speedMs) {
    if (!this.ctx) return;
    const f = 55 + rpm01 * 260 + (boost ? 60 : 0);
    this.engineOsc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(f * 0.5, this.ctx.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(0.05 + throttle * 0.09 + (boost ? 0.05 : 0), this.ctx.currentTime, 0.08);
    this.windGain.gain.setTargetAtTime(Math.min(0.16, speedMs / 90 * 0.16), this.ctx.currentTime, 0.1);
  }
  beep(freq, dur = 0.18, type = 'square', vol = 0.25) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    o.connect(g); g.connect(this.master); o.start(); o.stop(this.ctx.currentTime + dur);
  }
  impact() { if (this.ctx) this.beep(90, 0.12, 'sawtooth', 0.3); }
  boostWhoosh() { if (this.ctx) this.beep(220, 0.35, 'sawtooth', 0.12); }
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.9; return this.muted; }
  toggleMusic() { this.musicOn = !this.musicOn; if (this.musicGain) this.musicGain.gain.value = this.musicOn ? 0.32 : 0; return this.musicOn; }
  startMusic() {
    if (this.musicTimer || !this.ctx) return;
    const bass = [55, 55, 65.4, 55, 82.4, 55, 73.4, 65.4]; // A A C A E A D C
    const arp = [440, 523.25, 659.25, 880, 659.25, 523.25, 587.33, 783.99];
    this.nextNote = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => {
      if (!this.ctx || !this.musicOn || this.muted) { this.nextNote = Math.max(this.nextNote, this.ctx ? this.ctx.currentTime + 0.05 : 0); return; }
      while (this.nextNote < this.ctx.currentTime + 0.25) {
        const t = this.nextNote, i = this.step % 8;
        this._note(bass[i], t, 0.22, 'triangle', 0.5);
        this._note(arp[i], t, 0.14, 'square', 0.12);
        if (i % 2 === 0) this._note(arp[(i + 2) % 8] * 2, t + 0.11, 0.1, 'sine', 0.1);
        this.nextNote += 0.23; this.step++;
      }
    }, 90);
  }
  _note(freq, t, dur, type, vol) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + dur + 0.02);
  }
}
