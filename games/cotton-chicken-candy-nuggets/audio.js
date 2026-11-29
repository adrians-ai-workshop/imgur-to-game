// Synthesized 16-bit Arcade Audio Engine for Cotton Chicken Candy Nuggets
// Original upbeat carnival-brawler chiptune + arcade combat SFX (zero external assets)

class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicMode = 'none'; // 'none' | 'stage' | 'boss' | 'victory'
    this.step = 0;
    this.masterGain = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.32;
    this.masterGain.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.32, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  playTone(freq, duration, type = 'square', volume = 0.25, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted || !freq) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise(duration, volume = 0.25, bandpass = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = bandpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  // --- Combat & UI SFX ---
  sfxStart() {
    this.init();
    const notes = [330, 440, 554.37, 659.25, 880];
    notes.forEach((n, i) => this.playTone(n, 0.13, 'square', 0.28, null, i * 0.065));
  }

  sfxSelect() {
    this.init();
    this.playTone(587.33, 0.07, 'square', 0.2);
    this.playTone(880, 0.09, 'square', 0.18, null, 0.045);
  }

  sfxSwing() {
    this.playNoise(0.07, 0.16, 1800);
    this.playTone(340, 0.06, 'triangle', 0.12, 160);
  }

  sfxHit(heavy = false) {
    this.playNoise(heavy ? 0.14 : 0.08, heavy ? 0.42 : 0.26, heavy ? 620 : 1100);
    this.playTone(heavy ? 180 : 240, heavy ? 0.15 : 0.09, 'sawtooth', heavy ? 0.34 : 0.22, 55);
    if (heavy) {
      this.playTone(520, 0.08, 'square', 0.18, 220, 0.02);
    }
  }

  sfxPlayerHurt() {
    this.playNoise(0.14, 0.3, 500);
    this.playTone(220, 0.18, 'sawtooth', 0.28, 85);
  }

  sfxJump() {
    this.playTone(240, 0.13, 'triangle', 0.22, 620);
  }

  sfxSpecial() {
    this.playNoise(0.28, 0.25, 2200);
    const notes = [440, 587, 784, 1046, 784, 1046, 1318];
    notes.forEach((n, i) => this.playTone(n, 0.09, 'square', 0.22, n * 1.08, i * 0.045));
  }

  sfxPickup() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 0.1, 'triangle', 0.28, null, i * 0.05));
  }

  sfxCrateBreak() {
    this.playNoise(0.16, 0.35, 750);
    this.playTone(150, 0.12, 'square', 0.22, 60);
  }

  sfxGo() {
    this.playTone(659.25, 0.11, 'square', 0.24, null, 0);
    this.playTone(880, 0.18, 'square', 0.26, null, 0.11);
  }

  sfxTag() {
    this.playTone(440, 0.07, 'square', 0.22, 660, 0);
    this.playTone(660, 0.1, 'square', 0.22, 880, 0.06);
  }

  sfxBossWarn() {
    for (let i = 0; i < 3; i++) {
      this.playTone(320, 0.16, 'sawtooth', 0.26, 210, i * 0.24);
    }
  }

  sfxVictory() {
    const fanfare = [
      [523.25, 0.12, 0.0],
      [659.25, 0.12, 0.12],
      [783.99, 0.12, 0.24],
      [1046.5, 0.26, 0.36],
      [783.99, 0.12, 0.64],
      [1046.5, 0.45, 0.78]
    ];
    fanfare.forEach(([f, d, t]) => this.playTone(f, d, 'square', 0.28, null, t));
  }

  sfxGameOver() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => this.playTone(n, 0.24, 'sawtooth', 0.24, n * 0.92, i * 0.22));
  }

  // --- Original High-Energy Arcade Chiptune Loop ---
  startMusic(mode = 'stage') {
    if (this.musicMode === mode && this.musicTimer) return;
    this.stopMusic();
    this.musicMode = mode;
    this.step = 0;

    // 144 BPM 16th-note step (~104ms)
    const stepMs = mode === 'boss' ? 92 : 108;

    // Original arcade rock-chiptune riff with bouncy 8-syllable cadence
    // ("Cot-ton Chick-en Can-dy Nug-gets!") in E minor / G major pentatonic
    const stageLead = [
      659.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 659.25,
      783.99, 0, 880.0, 0, 783.99, 659.25, 587.33, 0,
      523.25, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25,
      493.88, 0, 587.33, 0, 659.25, 0, 0, 0,
      783.99, 0, 783.99, 880.0, 987.77, 0, 880.0, 783.99,
      880.0, 0, 659.25, 0, 783.99, 659.25, 587.33, 0,
      659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 880.0, 0,
      987.77, 0, 880.0, 783.99, 659.25, 0, 0, 0
    ];

    const stageBass = [
      164.81, 0, 164.81, 0, 196.0, 0, 164.81, 0,
      196.0, 0, 220.0, 0, 196.0, 0, 146.83, 0,
      130.81, 0, 130.81, 0, 146.83, 0, 164.81, 0,
      123.47, 0, 146.83, 0, 164.81, 0, 146.83, 0
    ];

    const bossLead = [
      329.63, 0, 392.0, 329.63, 466.16, 0, 440.0, 392.0,
      329.63, 0, 392.0, 440.0, 493.88, 0, 466.16, 0,
      523.25, 0, 493.88, 440.0, 392.0, 0, 440.0, 493.88,
      659.25, 0, 587.33, 523.25, 493.88, 0, 440.0, 0
    ];

    const bossBass = [
      110.0, 110.0, 0, 110.0, 130.81, 0, 123.47, 0,
      110.0, 110.0, 0, 130.81, 146.83, 0, 138.59, 0
    ];

    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const leadArr = mode === 'boss' ? bossLead : stageLead;
      const bassArr = mode === 'boss' ? bossBass : stageBass;

      const lead = leadArr[this.step % leadArr.length];
      const bass = bassArr[this.step % bassArr.length];

      if (lead > 0) {
        this.playTone(lead, stepMs / 1000 * 0.9, 'square', 0.11);
      }
      if (bass > 0) {
        this.playTone(bass, stepMs / 1000 * 1.2, 'triangle', 0.16);
      }
      // Snappy arcade percussion
      if (this.step % 4 === 0) {
        this.playTone(110, 0.06, 'sine', 0.18, 40);
      } else if (this.step % 4 === 2) {
        this.playNoise(0.05, 0.11, 2400);
      } else if (this.step % 2 === 1) {
        this.playNoise(0.025, 0.045, 5200);
      }

      this.step++;
    }, stepMs);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicMode = 'none';
  }
}

window.ArcadeAudio = ArcadeAudio;
