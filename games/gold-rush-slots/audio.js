// Synthesized sound effects (Web Audio) - no asset files needed.
const SFX = (() => {
    let ac = null, master = null, noiseBuf = null, spinLoop = null;
    let muted = localStorage.getItem('goldrush-muted') === '1';
    const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

    function ensure() {
        if (!ac) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            ac = new AC();
            master = ac.createGain();
            master.gain.value = muted ? 0 : 0.55;
            const comp = ac.createDynamicsCompressor();
            master.connect(comp);
            comp.connect(ac.destination);
        }
        if (ac.state === 'suspended') ac.resume();
        return ac;
    }

    function tone(freq, dur, o = {}) {
        if (!ensure()) return;
        const { type = 'sine', vol = 0.25, at = 0, slideTo = null, attack = 0.006 } = o;
        const t = ac.currentTime + at;
        const osc = ac.createOscillator(), g = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(master);
        osc.start(t); osc.stop(t + dur + 0.05);
    }

    function getNoise() {
        if (!noiseBuf) {
            noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        return noiseBuf;
    }

    function noise(dur, o = {}) {
        if (!ensure()) return;
        const { vol = 0.2, freq = 1000, q = 1, type = 'bandpass', at = 0, sweepTo = null } = o;
        const t = ac.currentTime + at;
        const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = getNoise();
        f.type = type; f.Q.value = q;
        f.frequency.setValueAtTime(freq, t);
        if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t, Math.random()); src.stop(t + dur + 0.05);
    }

    function arpeggio(notes, step, o = {}) {
        notes.forEach((n, i) => {
            tone(hz(n), o.dur || 0.35, { type: o.type || 'triangle', vol: o.vol || 0.22, at: i * step });
            if (o.sparkle) tone(hz(n + 12), 0.25, { type: 'sine', vol: 0.08, at: i * step + 0.02 });
        });
    }

    function chord(notes, dur, at, type = 'sawtooth', vol = 0.07) {
        notes.forEach(n => tone(hz(n), dur, { type, vol, at, attack: 0.03 }));
    }

    return {
        unlock: ensure,
        isMuted: () => muted,
        setMuted(m) {
            muted = m;
            localStorage.setItem('goldrush-muted', m ? '1' : '0');
            if (master) master.gain.value = m ? 0 : 0.55;
        },
        click() { tone(900, 0.05, { type: 'square', vol: 0.06 }); },
        error() { tone(190, 0.18, { type: 'sawtooth', vol: 0.12, slideTo: 120 }); },
        startSpin() {
            if (!ensure() || spinLoop) return;
            const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
            const lfo = ac.createOscillator(), lfoGain = ac.createGain();
            src.buffer = getNoise(); src.loop = true;
            f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 0.9;
            g.gain.value = 0.0001;
            g.gain.linearRampToValueAtTime(0.1, ac.currentTime + 0.15);
            lfo.frequency.value = 17; lfoGain.gain.value = 0.06;
            lfo.connect(lfoGain); lfoGain.connect(g.gain);
            src.connect(f); f.connect(g); g.connect(master);
            src.start(); lfo.start();
            tone(110, 0.5, { type: 'sine', vol: 0.18, slideTo: 330 });
            spinLoop = { src, lfo, g };
        },
        stopSpin() {
            if (!spinLoop) return;
            const { src, lfo, g } = spinLoop;
            spinLoop = null;
            g.gain.cancelScheduledValues(ac.currentTime);
            g.gain.setValueAtTime(g.gain.value, ac.currentTime);
            g.gain.linearRampToValueAtTime(0.0001, ac.currentTime + 0.15);
            src.stop(ac.currentTime + 0.2); lfo.stop(ac.currentTime + 0.2);
        },
        reelStop(i) {
            tone(165 + i * 9, 0.16, { type: 'sine', vol: 0.4, slideTo: 55 });
            noise(0.06, { vol: 0.14, freq: 2200, q: 0.7 });
        },
        scatter() {
            tone(hz(84), 0.7, { vol: 0.22 });
            tone(hz(91), 0.7, { vol: 0.18, at: 0.06 });
            tone(hz(96), 0.9, { vol: 0.12, at: 0.12 });
            noise(0.5, { vol: 0.08, freq: 800, sweepTo: 6000, q: 2 });
        },
        coinTick() {
            tone(1500 + Math.random() * 700, 0.07, { vol: 0.1 });
            tone(3100, 0.04, { vol: 0.04 });
        },
        win(tier) {
            if (tier === 0) {
                arpeggio([72, 76, 79, 84], 0.085, { sparkle: true });
            } else {
                arpeggio([67, 72, 76, 79, 84, 88, 91], 0.1, { type: 'triangle', vol: 0.24, sparkle: true });
                chord([60, 64, 67], 1.4, 0.45);
                chord([72, 76, 79, 84], 1.6, 0.75, 'square', 0.06);
                if (tier >= 2) { chord([67, 71, 74, 79], 1.6, 1.5, 'square', 0.06); chord([72, 76, 79, 84, 88], 2.2, 2.3, 'sawtooth', 0.06); }
                if (tier >= 3) { chord([76, 80, 83, 88], 2.5, 3.6, 'square', 0.06); }
                for (let i = 0; i < 6 + tier * 4; i++) noise(0.25, { vol: 0.07, freq: 4000, type: 'highpass', at: 0.4 + i * 0.3 });
            }
        },
        freeSpins() {
            arpeggio([60, 64, 67, 72, 76, 79, 84], 0.11, { type: 'sawtooth', vol: 0.1, dur: 0.4, sparkle: true });
            chord([60, 64, 67, 72], 1.6, 0.85, 'square', 0.07);
            noise(1.2, { vol: 0.1, freq: 300, sweepTo: 5000, q: 1.5 });
        },
        freeSpinsEnd() {
            arpeggio([84, 79, 76, 72, 67, 64, 60], 0.11, { type: 'triangle', vol: 0.2, sparkle: true });
            chord([60, 64, 67], 1.2, 0.8, 'triangle', 0.12);
        },
        welcome() {
            arpeggio([67, 72, 76, 79], 0.12, { type: 'triangle', vol: 0.2, sparkle: true });
            chord([60, 64, 67], 1.1, 0.5, 'triangle', 0.1);
        }
    };
})();
