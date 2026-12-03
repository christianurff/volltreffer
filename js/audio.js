// Synthetische Klänge mit der Web Audio API (keine Audiodateien nötig).

export class Sound {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.ambOn = true;
    this.amb = null;
    this.drawNode = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.on ? 0.9 : 0;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.pendingAmb) this.ambient(this.pendingAmb);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setOn(on) {
    this.on = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05);
  }

  get t() { return this.ctx ? this.ctx.currentTime : 0; }

  noise({ dur = 0.2, type = 'bandpass', f = 1000, f2, q = 1, gain = 0.3, attack = 0.005, at = 0, out } = {}) {
    if (!this.ctx) return null;
    const t0 = this.t + at;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.setValueAtTime(f, t0);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    fl.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(fl).connect(g).connect(out || this.master);
    src.start(t0, Math.random());
    src.stop(t0 + dur + 0.05);
    return { src, g, fl };
  }

  tone({ f = 440, f2, dur = 0.2, type = 'sine', gain = 0.2, attack = 0.005, at = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.t + at;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  // Bogen spannen: leises Knarzen
  drawStart() {
    if (!this.ctx) return;
    this.drawStop();
    const t0 = this.t;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const fl = this.ctx.createBiquadFilter();
    fl.type = 'bandpass';
    fl.Q.value = 9;
    fl.frequency.setValueAtTime(260, t0);
    fl.frequency.linearRampToValueAtTime(720, t0 + 0.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.08);
    g.gain.exponentialRampToValueAtTime(0.03, t0 + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 28;
    const lg = this.ctx.createGain();
    lg.gain.value = 0.04;
    lfo.connect(lg).connect(g.gain);
    src.connect(fl).connect(g).connect(this.master);
    src.start(t0);
    lfo.start(t0);
    src.stop(t0 + 1);
    lfo.stop(t0 + 1);
    this.drawNode = { src, lfo, g };
  }
  drawStop() {
    if (this.drawNode && this.ctx) {
      try {
        this.drawNode.g.gain.cancelScheduledValues(this.t);
        this.drawNode.g.gain.setTargetAtTime(0.0001, this.t, 0.02);
      } catch (e) { /* bereits gestoppt */ }
      this.drawNode = null;
    }
  }

  release() {
    this.drawStop();
    this.tone({ f: 150, f2: 92, dur: 0.28, type: 'triangle', gain: 0.45 });
    this.tone({ f: 300, f2: 210, dur: 0.18, type: 'sine', gain: 0.12 });
    this.noise({ dur: 0.06, type: 'highpass', f: 2500, gain: 0.25 });
    this.noise({ dur: 0.45, type: 'bandpass', f: 1600, f2: 500, q: 1.2, gain: 0.12, attack: 0.03 });
  }

  whoosh(dur = 0.5) {
    this.noise({ dur, type: 'bandpass', f: 1800, f2: 420, q: 1.5, gain: 0.14, attack: dur * 0.3 });
  }

  hit(score) {
    this.tone({ f: 170, f2: 55, dur: 0.22, type: 'sine', gain: 0.7 });
    this.noise({ dur: 0.09, type: 'lowpass', f: 1200, gain: 0.5 });
    if (score >= 9) {
      const base = score === 10 ? 880 : 660;
      [1, 1.25, 1.5, 2].forEach((m, i) => this.tone({ f: base * m, dur: 0.5, type: 'sine', gain: 0.09, at: 0.08 + i * 0.07 }));
    } else if (score >= 7) {
      [1, 1.25].forEach((m, i) => this.tone({ f: 660 * m, dur: 0.35, gain: 0.07, at: 0.08 + i * 0.07 }));
    }
  }

  ground() {
    this.tone({ f: 95, f2: 45, dur: 0.18, type: 'sine', gain: 0.5 });
    this.noise({ dur: 0.14, type: 'lowpass', f: 500, gain: 0.35 });
  }

  miss() {
    this.tone({ f: 330, f2: 220, dur: 0.35, type: 'triangle', gain: 0.08 });
  }

  // leises Tick, wenn die mitzählende Weite springt
  tick(up = true) {
    this.tone({ f: up ? 1250 : 1050, dur: 0.035, type: 'triangle', gain: 0.05 });
  }
  click() {
    this.tone({ f: 720, dur: 0.05, type: 'sine', gain: 0.08 });
  }

  good() {
    [1, 1.26, 1.5].forEach((m, i) => this.tone({ f: 523 * m, dur: 0.4, gain: 0.1, at: i * 0.08 }));
  }
  bad() {
    this.tone({ f: 260, f2: 180, dur: 0.3, type: 'triangle', gain: 0.1 });
  }

  star(i) {
    this.tone({ f: 660 * Math.pow(1.26, i), dur: 0.45, type: 'sine', gain: 0.14 });
    this.tone({ f: 1320 * Math.pow(1.26, i), dur: 0.3, type: 'sine', gain: 0.05 });
  }

  // ---------- Atmosphäre ----------
  setAmbientOn(on) {
    this.ambOn = on;
    if (!on) this.stopAmbient();
    else if (this.lastAmb) this.ambient(this.lastAmb);
  }

  ambient(kind) {
    this.lastAmb = kind;
    if (!this.ctx) { this.pendingAmb = kind; return; }
    this.stopAmbient();
    if (!this.ambOn) return;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
    bus.connect(this.master);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = kind === 'sea' ? 700 : kind === 'wind' ? 520 : 380;
    const g = ctx.createGain();
    g.gain.value = kind === 'sea' ? 0.06 : kind === 'wind' ? 0.05 : 0.022;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = kind === 'sea' ? 0.12 : 0.07;
    const lg = ctx.createGain();
    lg.gain.value = kind === 'sea' ? 0.045 : 0.015;
    lfo.connect(lg).connect(g.gain);
    src.connect(fl).connect(g).connect(bus);
    src.start();
    lfo.start();
    const timers = [];
    const self = this;
    const sched = (fn, min, max) => {
      const loop = () => {
        fn();
        timers.push(setTimeout(loop, (min + Math.random() * (max - min)) * 1000));
      };
      timers.push(setTimeout(loop, (min + Math.random() * (max - min)) * 1000));
    };
    if (kind === 'birds') {
      sched(() => {
        const n = 2 + Math.floor(Math.random() * 4);
        const base = 2400 + Math.random() * 1600;
        for (let i = 0; i < n; i++) {
          const t0 = ctx.currentTime + i * (0.09 + Math.random() * 0.05);
          const o = ctx.createOscillator();
          const gg = ctx.createGain();
          o.frequency.setValueAtTime(base, t0);
          o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.4), t0 + 0.05);
          o.frequency.exponentialRampToValueAtTime(base * 0.9, t0 + 0.08);
          gg.gain.setValueAtTime(0.0001, t0);
          gg.gain.exponentialRampToValueAtTime(0.018, t0 + 0.01);
          gg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
          o.connect(gg).connect(bus);
          o.start(t0);
          o.stop(t0 + 0.12);
        }
      }, 1.5, 5);
    } else if (kind === 'crickets') {
      sched(() => {
        for (let i = 0; i < 3; i++) {
          const t0 = ctx.currentTime + i * 0.12;
          const o = ctx.createOscillator();
          const gg = ctx.createGain();
          o.frequency.value = 4300;
          gg.gain.setValueAtTime(0.0001, t0);
          gg.gain.exponentialRampToValueAtTime(0.008, t0 + 0.01);
          gg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
          o.connect(gg).connect(bus);
          o.start(t0);
          o.stop(t0 + 0.08);
        }
      }, 0.6, 1.6);
    } else if (kind === 'sea') {
      sched(() => {
        self.noise({ dur: 0.5, type: 'bandpass', f: 3200, q: 6, gain: 0.01, out: bus });
      }, 4, 9);
    }
    this.amb = { src, lfo, bus, timers };
  }

  stopAmbient() {
    if (!this.amb) return;
    const a = this.amb;
    a.timers.forEach(clearTimeout);
    try {
      a.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      a.src.stop(this.ctx.currentTime + 1.5);
      a.lfo.stop(this.ctx.currentTime + 1.5);
    } catch (e) { /* ignorieren */ }
    this.amb = null;
  }
}
