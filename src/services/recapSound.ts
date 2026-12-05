// Tiny WebAudio sound-scape for the Year Recap. Everything is synthesised (no audio files):
//  • a soft, slowly-breathing ambient pad
//  • occasional gentle "sparkle" notes
//  • a celebration chime and a subtle whoosh between slides
// Browsers only allow audio after a user gesture, so call `unlock()` from a click handler.

const KEY = 'dropgit_recap_sound';

class RecapSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private stopNodes: (() => void)[] = [];
  private sparkleTimer: number | null = null;
  private playing = false;

  isEnabled(): boolean {
    try {
      return localStorage.getItem(KEY) !== 'off';
    } catch {
      return true;
    }
  }

  setEnabled(on: boolean) {
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      /* ignore */
    }
    if (!on) this.stopAmbient();
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC: typeof AudioContext | undefined =
      typeof window !== 'undefined' ? window.AudioContext || (window as any).webkitAudioContext : undefined;
    if (!AC) return null;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** Call from a user gesture (click / tap). */
  unlock() {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  private note(freq: number, when: number, dur: number, peak: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g).connect(this.master);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  startAmbient() {
    if (!this.isEnabled() || this.playing) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    this.playing = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.connect(this.master);

    // Cmaj(add9)-ish pad, each voice breathes on its own slow LFO
    [130.81, 196.0, 293.66, 329.63, 493.88].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const voice = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      osc.type = i % 2 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.detune.value = (i - 2) * 4;
      voice.gain.value = 0.05;
      lfo.frequency.value = 0.06 + i * 0.027;
      lfoDepth.gain.value = 0.03;
      lfo.connect(lfoDepth).connect(voice.gain);
      osc.connect(voice).connect(filter);
      osc.start();
      lfo.start();
      this.stopNodes.push(() => {
        try { osc.stop(); lfo.stop(); } catch { /* already stopped */ }
      });
    });

    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(0.55, ctx.currentTime, 0.9);

    const pent = [659.25, 783.99, 880.0, 1046.5, 1318.5];
    this.sparkleTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      this.note(pent[Math.floor(Math.random() * pent.length)], this.ctx.currentTime, 1.6, 0.025);
    }, 3800);
  }

  stopAmbient() {
    if (!this.playing) return;
    this.playing = false;
    if (this.sparkleTimer !== null) {
      window.clearInterval(this.sparkleTimer);
      this.sparkleTimer = null;
    }
    const ctx = this.ctx;
    if (ctx && this.master) this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    const nodes = this.stopNodes;
    this.stopNodes = [];
    window.setTimeout(() => nodes.forEach((stop) => stop()), 900);
  }

  chime() {
    const ctx = this.ctx;
    if (!this.isEnabled() || !ctx || ctx.state !== 'running' || !this.master) return;
    // master is ~0 before ambient fades in, so route chime through a temp gain
    const out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(ctx.destination);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const when = ctx.currentTime + i * 0.09;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.12, when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 1.1);
      osc.connect(g).connect(out);
      osc.start(when);
      osc.stop(when + 1.2);
    });
  }

  whoosh() {
    const ctx = this.ctx;
    if (!this.isEnabled() || !ctx || ctx.state !== 'running') return;
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(500, ctx.currentTime);
    bp.frequency.exponentialRampToValueAtTime(2200, ctx.currentTime + 0.2);
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start();
  }
}

export const recapSound = new RecapSound();
