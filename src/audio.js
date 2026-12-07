import { rand, clamp } from "./utils.js";

const mtof = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

const MODES = {
  menu: {
    bpm: 76,
    root: 38,
    scale: [0, 2, 3, 5, 7, 8, 10],
    drums: 0.08,
    bass: [0, 0, 4, 0, 6, 0, 3, 0],
    lead: [],
    pad: true,
    swing: 0.05,
    energy: 0.25,
  },
  jungle: {
    bpm: 104,
    root: 38,
    scale: [0, 1, 3, 5, 7, 8, 10],
    drums: 1,
    bass: [0, 0, 7, 0, 0, 3, 0, 6],
    lead: [12, 15, 19, 22, 19, 15, 12, 10],
    pad: true,
    energy: 0.65,
  },
  temple: {
    bpm: 92,
    root: 36,
    scale: [0, 2, 3, 5, 7, 9, 10],
    drums: 0.8,
    bass: [0, 0, 5, 0, 3, 0, 7, 0],
    lead: [12, 14, 19, 21, 19, 14, 12, 9],
    pad: true,
    energy: 0.48,
  },
  fortress: {
    bpm: 118,
    root: 34,
    scale: [0, 1, 3, 5, 6, 8, 10],
    drums: 1,
    bass: [0, 0, 0, 1, 0, 0, 6, 3],
    lead: [12, 13, 18, 19, 18, 13, 12, 8],
    pad: true,
    energy: 0.72,
  },
  boss: {
    bpm: 142,
    root: 34,
    scale: [0, 1, 3, 5, 6, 8, 11],
    drums: 1.35,
    bass: [0, 0, 1, 0, 0, 6, 5, 3],
    lead: [12, 13, 15, 18, 19, 18, 15, 13],
    pad: true,
    energy: 1,
  },
  victory: {
    bpm: 84,
    root: 41,
    scale: [0, 2, 4, 7, 9, 12, 14],
    drums: 0.35,
    bass: [0, 0, 7, 0, 5, 0, 9, 0],
    lead: [12, 16, 19, 24, 19, 16, 12, 7],
    pad: true,
    energy: 0.38,
  },
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.ready = false;
    this.muted = false;
    this.mode = "menu";
    this.step = 0;
    this.nextStepTime = 0;
    this.interval = null;
    this.noise = null;
    this.delay = null;
    this.verb = null;
    this.lastShot = 0;
    this.lastImpact = 0;
    this._birdTimer = 0;
    this._boomGain = 1;
    this._unlocked = false;
    this._victoryArmed = false;
  }

  async init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") await this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    if (ctx.state === "suspended") await ctx.resume();

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.24;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.72;
    this.master.connect(compressor);
    compressor.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.0001;
    this.musicBus.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.58;
    this.sfxBus.connect(this.master);

    // Shared noise buffer.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;

    // Cavernous, cheap generated reverb.
    const impulseLength = Math.floor(ctx.sampleRate * 2.4);
    const impulse = ctx.createBuffer(2, impulseLength, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = impulse.getChannelData(c);
      for (let i = 0; i < impulseLength; i++) {
        const t = i / impulseLength;
        ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 300 ? i / 300 : 1);
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    this.verb = ctx.createGain();
    this.verb.gain.value = 0.22;
    this.verb.connect(convolver);
    convolver.connect(this.master);

    // Slap delay for the synth arpeggios.
    this.delay = ctx.createDelay(0.8);
    this.delay.delayTime.value = 0.245;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.27;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 2200;
    const delayGain = ctx.createGain();
    delayGain.gain.value = 0.35;
    this.delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(this.delay);
    delayFilter.connect(delayGain);
    delayGain.connect(this.musicBus);

    // Low, breathing ambience.
    const amb = ctx.createBufferSource();
    amb.buffer = buffer;
    amb.loop = true;
    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = "lowpass";
    ambFilter.frequency.value = 360;
    const ambGain = ctx.createGain();
    ambGain.gain.value = 0.04;
    amb.connect(ambFilter);
    ambFilter.connect(ambGain);
    ambGain.connect(this.master);
    amb.start();

    this.ready = true;
    this.nextStepTime = ctx.currentTime + 0.12;
    this.setMode(this.mode, true);
    this.interval = window.setInterval(() => this._tick(), 25);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMode(mode, force = false) {
    if (!MODES[mode]) return;
    if (mode === this.mode && !force) return;
    this.mode = mode;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const target = mode === "menu" ? 0.11 : mode === "boss" ? 0.215 : 0.16;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(target, now, 0.45);
    this.step = 0;
    this.nextStepTime = now + 0.08;
  }

  _tick() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const lookahead = 0.16;
    while (this.nextStepTime < ctx.currentTime + lookahead) {
      this._scheduleStep(this.step, this.nextStepTime);
      const cfg = MODES[this.mode];
      this.nextStepTime += 60 / cfg.bpm / 4;
      this.step++;
    }
  }

  _scheduleStep(step, time) {
    const cfg = MODES[this.mode];
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const beatStep = s % 4;
    const energy = cfg.energy;
    const root = cfg.root;

    // --- DRUMS ---
    if (cfg.drums > 0.2) {
      if (beatStep === 0 && (s === 0 || s === 8 || (this.mode === "boss" && s === 14))) {
        this._kick(time, this.mode === "boss" ? 1.15 : 0.9);
      }
      if ((s === 4 || s === 12) && cfg.drums > 0.4) {
        this._snare(time, 0.5 * cfg.drums + rand(-0.03, 0.03));
      }
      if (cfg.drums > 0.5 && (s % 2 === 1 || this.mode === "boss")) {
        this._hat(time, this.mode === "boss" ? 0.09 : 0.055, s % 4 === 3 ? 0.5 : 1);
      }
      if (this.mode === "fortress" && (s === 3 || s === 7 || s === 11)) {
        this._metalHit(time, 0.17);
      }
      if (this.mode === "boss" && (s === 6 || s === 14)) {
        this._tom(time, 60, 0.35);
      }
    }

    // --- BASS ---
    const bassPattern = cfg.bass;
    const bassActive =
      s === 0 ||
      s === 3 ||
      s === 6 ||
      s === 8 ||
      s === 11 ||
      (this.mode === "boss" && s % 2 === 0);
    if (bassActive) {
      const idx = Math.floor(s / 2) % bassPattern.length;
      const degree = bassPattern[idx];
      const octaveOffset = this.mode === "fortress" && s > 7 ? 0 : 0;
      this._bass(time, mtof(root + degree + octaveOffset), (60 / cfg.bpm / 4) * 2.4, 0.16 + energy * 0.07);
    }

    // --- ARPEGGIO / LEAD ---
    const leadPattern = cfg.lead;
    const arpActive =
      leadPattern.length > 0 &&
      (this.mode === "boss" ? s % 2 === 0 : s === 0 || s === 2 || s === 5 || s === 8 || s === 12);
    if (arpActive) {
      const note = leadPattern[(Math.floor((step + bar * 3) / 2) + 2) % leadPattern.length];
      const octave = this.mode === "boss" ? 0 : 0;
      this._lead(time, mtof(root + 24 + note + octave), 60 / cfg.bpm / 4, this.mode === "boss" ? 0.07 : 0.055);
    }

    // --- PADS ---
    if (cfg.pad && s === 0 && bar % 2 === 0) {
      const chord = this.mode === "victory" ? [0, 4, 7, 12] : this.mode === "boss" ? [0, 1, 7, 8] : [0, 3, 7, 10];
      const dur = (60 / cfg.bpm) * 8;
      chord.forEach((d, i) => {
        this._pad(
          time + i * 0.015,
          mtof(root + 12 + d),
          dur,
          this.mode === "menu" ? 0.06 : 0.042,
          i
        );
      });
    }

    // --- SPARSE AMBIENT TEXTURE ---
    if (this.mode === "jungle" && s === 8 && Math.random() < 0.28) {
      this._bird(time + rand(0.4, 1.8));
    }
    if (this.mode === "temple" && s === 0 && Math.random() < 0.22) {
      this._chant(time, root + 12);
    }
    if (this.mode === "fortress" && s === 0 && Math.random() < 0.18) {
      this._distantAlarm(time);
    }
    if (this.mode === "boss" && s === 0 && Math.random() < 0.12) this._bossSub(time);
  }

  // ---------- MUSIC VOICES ----------
  _kick(time, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(132, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.12);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.32);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.36);
  }

  _snare(time, gain) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1650;
    filter.Q.value = 0.8;
    filter.frequency.exponentialRampToValueAtTime(900, time + 0.13);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    src.start(time, rand(0, 1.2));
    src.stop(time + 0.18);
  }

  _hat(time, gain, accent = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain * accent, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    src.start(time, rand(0, 1.4));
    src.stop(time + 0.045);
  }

  _metalHit(time, gain) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = rand(380, 1300);
    filter.Q.value = 11;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rand(0.6, 1.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.7);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    g.connect(this.verb);
    src.start(time, rand(0, 1));
    src.stop(time + 0.75);
  }

  _tom(time, freq, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 2.4, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  _bass(time, freq, dur, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    sub.type = "sine";
    sub.frequency.value = freq / 2;
    filter.type = "lowpass";
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(220, time);
    filter.frequency.exponentialRampToValueAtTime(760, time + 0.04);
    filter.frequency.exponentialRampToValueAtTime(180, time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.05);
    sub.stop(time + dur + 0.05);
  }

  _lead(time, freq, dur, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = "triangle";
    osc2.type = "sawtooth";
    osc.frequency.value = freq;
    osc2.frequency.value = freq * 1.004;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(4200, time);
    filter.frequency.exponentialRampToValueAtTime(1100, time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(gain, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 1.5);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    g.connect(this.delay);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur * 1.6);
    osc2.stop(time + dur * 1.6);
  }

  _pad(time, freq, dur, gain, voice) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc2.type = "sawtooth";
    osc.frequency.value = freq * (voice % 2 === 0 ? 1 : 1.005);
    osc2.frequency.value = freq * (voice % 2 === 0 ? 0.997 : 0.5);
    filter.type = "lowpass";
    filter.frequency.value = 650 + voice * 90;
    filter.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(gain, time + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.3);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    g.connect(this.verb);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.4);
    osc2.stop(time + dur + 0.4);
  }

  _distantAlarm(time) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = 420;
    filter.type = "bandpass";
    filter.frequency.value = 900;
    filter.Q.value = 3;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.012, time + 0.2);
    g.gain.linearRampToValueAtTime(0.0001, time + 0.9);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.verb);
    osc.start(time);
    osc.stop(time + 1);
  }

  _chant(time, midi) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = "sine";
    osc.frequency.value = mtof(midi);
    filter.type = "lowpass";
    filter.frequency.value = 800;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.02, time + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 2.6);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.verb);
    osc.start(time);
    osc.stop(time + 2.7);
  }

  _bossSub(time) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(52, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.5);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.09, time + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.6);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.7);
  }

  _bird(time) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const pan = ctx.createStereoPanner();
    const g = ctx.createGain();
    osc.type = "sine";
    const base = rand(1500, 2600);
    osc.frequency.setValueAtTime(base, time);
    osc.frequency.exponentialRampToValueAtTime(base * rand(1.2, 1.8), time + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.8, time + 0.16);
    pan.pan.value = rand(-0.8, 0.8);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.018, time + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
    osc.connect(g);
    g.connect(pan);
    pan.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  // ---------- SFX ----------
  _sfxNoise(duration, type, freq, gain, opts = {}) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    if (opts.endFreq) filter.frequency.exponentialRampToValueAtTime(opts.endFreq, t + duration);
    filter.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    if (opts.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(opts.pan, -1, 1);
      g.disconnect();
      g.connect(p);
      p.connect(this.sfxBus);
    }
    if (opts.verb) g.connect(this.verb);
    src.start(t, rand(0, 1));
    src.stop(t + duration + 0.05);
  }

  _sfxTone(type, f0, f1, duration, gain, opts = {}) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + duration * (opts.glide ?? 0.8));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(this.sfxBus);
    if (opts.verb) g.connect(this.verb);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  shoot(weapon = "rifle") {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShot < 0.025) return;
    this.lastShot = now;
    if (weapon === "laser") {
      this._sfxTone("sawtooth", 1750, 180, 0.2, 0.12, { glide: 0.6 });
      this._sfxTone("sine", 2800, 700, 0.14, 0.05);
      this._sfxNoise(0.12, "highpass", 4000, 0.05, { q: 1.2 });
    } else if (weapon === "spread") {
      this._sfxTone("square", 160, 55, 0.16, 0.1, { glide: 0.5 });
      this._sfxNoise(0.2, "lowpass", 1400, 0.18, { attack: 0.002 });
      this._sfxNoise(0.1, "bandpass", 3300, 0.08, { q: 0.8 });
    } else if (weapon === "flame") {
      this._sfxNoise(0.14, "bandpass", 700, 0.075, { q: 0.7, endFreq: 440 });
    } else {
      this._sfxTone("square", 145, 52, 0.09, 0.08, { glide: 0.4 });
      this._sfxNoise(0.11, "lowpass", 2100, 0.14, { endFreq: 300 });
      this._sfxNoise(0.045, "highpass", 3800, 0.055);
    }
  }

  enemyShoot() {
    if (!this.ready) return;
    if (this.ctx.currentTime - this.lastShot < 0.04) return;
    this._sfxTone("sawtooth", 440, 140, 0.12, 0.035);
    this._sfxNoise(0.1, "bandpass", 1800, 0.05, { q: 2 });
  }

  heavyShoot() {
    this._sfxTone("square", 110, 40, 0.2, 0.08);
    this._sfxNoise(0.25, "lowpass", 900, 0.1);
  }

  explosion(scale = 1) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpact < 0.05) return;
    this.lastImpact = now;
    this._sfxNoise(0.55 + scale * 0.3, "lowpass", 1700, 0.26 * scale, {
      endFreq: 110,
      attack: 0.008,
      verb: true,
    });
    this._sfxTone("sine", 110, 28, 0.55 + scale * 0.35, 0.26 * scale, { glide: 0.35, verb: true });
    this._sfxNoise(0.22, "highpass", 2600, 0.07 * scale);
  }

  impact() {
    if (!this.ready) return;
    this._sfxNoise(0.08, "bandpass", 2500, 0.055, { q: 3, endFreq: 900 });
  }

  hit() {
    if (!this.ready) return;
    this._sfxTone("square", 90, 32, 0.25, 0.14, { glide: 0.4 });
    this._sfxNoise(0.25, "lowpass", 1800, 0.16, { endFreq: 200, verb: true });
  }

  playerHurt() {
    if (!this.ready) return;
    this._sfxTone("sawtooth", 160, 48, 0.4, 0.15, { glide: 0.3 });
    this._sfxNoise(0.35, "bandpass", 600, 0.13, { q: 0.7, verb: true });
  }

  jump() {
    this._sfxNoise(0.12, "highpass", 600, 0.05, { endFreq: 2500 });
    this._sfxTone("triangle", 200, 420, 0.12, 0.04);
  }

  land() {
    this._sfxNoise(0.11, "lowpass", 420, 0.08, { endFreq: 120 });
  }

  dash() {
    this._sfxNoise(0.32, "bandpass", 800, 0.1, { q: 0.7, endFreq: 3200 });
    this._sfxTone("sawtooth", 220, 70, 0.22, 0.04);
  }

  pickup(kind = "weapon") {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const notes = kind === "health" ? [62, 69, 74] : kind === "grenade" ? [60, 67, 72] : [64, 71, 76, 83];
    notes.forEach((n, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = mtof(n);
      const at = t + i * 0.07;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.085, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      osc.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.verb);
      osc.start(at);
      osc.stop(at + 0.28);
    });
  }

  checkpoint() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [45, 52, 57, 64].forEach((n, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = mtof(n);
      g.gain.setValueAtTime(0.0001, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.06, t + i * 0.08 + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 1.4);
      osc.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.verb);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 1.5);
    });
  }

  grenade() {
    this._sfxNoise(0.18, "bandpass", 900, 0.06);
    this._sfxTone("triangle", 340, 180, 0.18, 0.05);
  }

  ui() {
    this._sfxTone("square", 660, 330, 0.055, 0.035);
    this._sfxNoise(0.04, "highpass", 3200, 0.025);
  }

  uiBack() {
    this._sfxTone("square", 260, 130, 0.08, 0.04);
  }

  alarm() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = i % 2 ? 420 : 620;
      g.gain.setValueAtTime(0.0001, t + i * 0.34);
      g.gain.linearRampToValueAtTime(0.045, t + i * 0.34 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.34 + 0.3);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 900;
      filter.Q.value = 2;
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.verb);
      osc.start(t + i * 0.34);
      osc.stop(t + i * 0.34 + 0.32);
    }
  }

  bossRoar() {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc2.type = "square";
    osc.frequency.setValueAtTime(58, t);
    osc.frequency.linearRampToValueAtTime(36, t + 1.6);
    osc2.frequency.setValueAtTime(87, t);
    osc2.frequency.linearRampToValueAtTime(54, t + 1.6);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.linearRampToValueAtTime(140, t + 1.5);
    filter.Q.value = 5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.verb);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 1.9);
    osc2.stop(t + 1.9);
    this._sfxNoise(1.2, "lowpass", 800, 0.12, { endFreq: 100, verb: true });
  }

  shockwave() {
    this._sfxTone("sine", 70, 24, 0.7, 0.23, { glide: 0.35, verb: true });
    this._sfxNoise(0.5, "lowpass", 450, 0.16, { endFreq: 80, verb: true });
  }

  phaseShift() {
    this._sfxTone("sawtooth", 90, 900, 0.8, 0.08, { glide: 0.9 });
    this._sfxNoise(0.9, "bandpass", 700, 0.12, { endFreq: 4800, q: 1.2, verb: true });
  }

  victory() {
    if (!this.ready) return;
    this.setMode("victory");
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.4;
    [53, 57, 60, 65, 69, 72, 77].forEach((n, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i > 3 ? "triangle" : "sawtooth";
      osc.frequency.value = mtof(n);
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 2000;
      g.gain.setValueAtTime(0.0001, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.07, t + i * 0.16 + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 2.2);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      g.connect(this.verb);
      osc.start(t + i * 0.16);
      osc.stop(t + i * 0.16 + 2.3);
    });
  }

  death() {
    if (!this.ready) return;
    this.setMode("menu");
    this._sfxTone("sawtooth", 200, 30, 1.8, 0.12, { glide: 0.6, verb: true });
    this._sfxNoise(1.6, "lowpass", 1300, 0.12, { endFreq: 60, verb: true });
  }
}
