/* ============================================================
   BREAK THE ICE — procedural WebAudio (no external assets)
   Exposes a global `Sound` object used by game.js.
   ============================================================ */
(function () {
  "use strict";

  var ctx = null;
  var master = null;
  var musicGain = null;
  var sfxGain = null;
  var muted = false;
  var started = false;
  var musicTimer = null;
  var musicStep = 0;

  function ensure() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.9;
      sfxGain.connect(master);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.34;
      musicGain.connect(master);
    } catch (e) {
      ctx = null;
      return false;
    }
    return true;
  }

  function resume() {
    if (!started) return;
    if (!ensure()) return;
    if (ctx.state === "suspended") ctx.resume();
  }

  function now() { return ctx.currentTime; }

  function blip(opts) {
    if (!ctx || muted) return;
    var t = now();
    var o = opts || {};
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = o.type || "square";
    var f0 = o.f0 || 440;
    var f1 = o.f1 == null ? f0 : o.f1;
    var dur = o.dur || 0.12;
    var vol = o.vol == null ? 0.3 : o.vol;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(o.dest || sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(opts) {
    if (!ctx || muted) return;
    var t = now();
    var o = opts || {};
    var dur = o.dur || 0.15;
    var vol = o.vol == null ? 0.3 : o.vol;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var filter = ctx.createBiquadFilter();
    filter.type = o.filter || "bandpass";
    filter.frequency.value = o.freq || 1200;
    filter.Q.value = o.q || 1.0;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(g); g.connect(o.dest || sfxGain);
    src.start(t);
    src.stop(t + dur);
  }
  // --- public SFX -------------------------------------------------------
  var Sound = {
    unlock: function () { started = true; resume(); },
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : 0.9;
    },
    toggleMute: function () { this.setMuted(!muted); return muted; },

    crack: function (combo) {
      resume();
      var p = Math.min(1, (combo || 1) / 12);
      noise({ dur: 0.12, vol: 0.28, freq: 900 + p * 1600, q: 0.8 });
      blip({ type: "triangle", f0: 300 + p * 500, f1: 120 + p * 200, dur: 0.1, vol: 0.16 });
    },
    shatter: function (combo) {
      resume();
      this.crack(combo);
      noise({ dur: 0.22, vol: 0.22, freq: 2600, q: 0.5, filter: "highpass" });
    },
    slam: function () {
      resume();
      blip({ type: "sine", f0: 160, f1: 50, dur: 0.16, vol: 0.4 });
      noise({ dur: 0.1, vol: 0.18, freq: 400, q: 0.7 });
    },
    whiff: function () {
      resume();
      noise({ dur: 0.08, vol: 0.08, freq: 700, q: 0.6, filter: "highpass" });
    },
    fish: function () {
      resume();
      blip({ type: "square", f0: 700, f1: 1200, dur: 0.09, vol: 0.22 });
      blip({ type: "square", f0: 1200, f1: 1800, dur: 0.09, vol: 0.18 });
    },
    comboUp: function (n) {
      resume();
      var base = 500 + Math.min(10, n) * 60;
      blip({ type: "square", f0: base, f1: base * 1.4, dur: 0.08, vol: 0.14 });
    },
    rageReady: function () {
      resume();
      blip({ type: "sawtooth", f0: 300, f1: 900, dur: 0.3, vol: 0.2 });
      blip({ type: "square", f0: 600, f1: 1200, dur: 0.3, vol: 0.12 });
    },
    rage: function () {
      resume();
      blip({ type: "sawtooth", f0: 220, f1: 40, dur: 0.6, vol: 0.5 });
      blip({ type: "square", f0: 110, f1: 30, dur: 0.6, vol: 0.35 });
      noise({ dur: 0.5, vol: 0.4, freq: 1800, q: 0.4 });
      noise({ dur: 0.7, vol: 0.3, freq: 300, q: 0.6 });
    },
    waveClear: function () {
      resume();
      var notes = [523, 659, 784, 1047];
      notes.forEach(function (f, i) {
        setTimeout(function () { blip({ type: "triangle", f0: f, f1: f, dur: 0.16, vol: 0.22 }); }, i * 90);
      });
    },
    lifeLost: function () {
      resume();
      blip({ type: "sawtooth", f0: 300, f1: 90, dur: 0.4, vol: 0.3 });
    },
    gameOver: function () {
      resume();
      var notes = [440, 349, 262, 196];
      notes.forEach(function (f, i) {
        setTimeout(function () { blip({ type: "triangle", f0: f, f1: f * 0.98, dur: 0.3, vol: 0.24 }); }, i * 160);
      });
    },
    ui: function () {
      resume();
      blip({ type: "square", f0: 660, f1: 880, dur: 0.06, vol: 0.14 });
    },
    // --- simple looping music ------------------------------------------
    startMusic: function () {
      resume();
      if (!ctx || musicTimer) return;
      musicStep = 0;
      var scale = [220, 262, 294, 330, 392, 440, 523];
      var bass = [110, 110, 131, 98];
      var beat = 0;
      musicTimer = setInterval(function () {
        if (muted || !ctx) return;
        var t = now();
        if (beat % 4 === 0) {
          var b = bass[Math.floor(beat / 4) % bass.length];
          var o = ctx.createOscillator(); var g = ctx.createGain();
          o.type = "triangle"; o.frequency.value = b;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
          o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.45);
        }
        if (beat % 2 === 0) {
          var n = scale[(beat * 3) % scale.length];
          var o2 = ctx.createOscillator(); var g2 = ctx.createGain();
          o2.type = "square"; o2.frequency.value = n * 2;
          g2.gain.setValueAtTime(0.0001, t);
          g2.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
          g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
          o2.connect(g2); g2.connect(musicGain); o2.start(t); o2.stop(t + 0.2);
        }
        musicStep++; beat++;
      }, 220);
    },
    stopMusic: function () {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    }
  };

  window.Sound = Sound;
})();