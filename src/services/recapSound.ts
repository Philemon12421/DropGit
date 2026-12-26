// Playback and settings for the Year Recap: background track, sound effects, volume and mute.
// Browsers only allow audio after a user gesture, so call `unlock()` from a click handler.

import { TRACKS, chimeAt, getLoop, whooshAt, type TrackId } from './recapMusic.ts';

const KEYS = {
  on: 'dropgit_recap_sound',
  track: 'dropgit_recap_track',
  volume: 'dropgit_recap_volume',
  effects: 'dropgit_recap_effects',
};

// The synth tracks are mixed quietly; uploaded songs are already mastered, so they are not boosted.
const gainFor = (track: TrackId, volume: number) => (track === 'custom' ? volume : volume * 2.2);

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}

export interface SoundSettings {
  enabled: boolean;
  track: TrackId;
  volume: number; // 0..1, music only
  effects: boolean;
}

function initialSettings(): SoundSettings {
  const saved = read(KEYS.track) as TrackId | null;
  const volume = Number(read(KEYS.volume) ?? 0.7);
  return {
    enabled: read(KEYS.on) !== 'off',
    track: TRACKS.some((t) => t.id === saved) ? (saved as TrackId) : new Date().getMonth() === 11 ? 'christmas' : 'pop',
    volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.7,
    effects: read(KEYS.effects) !== 'off',
  };
}

class RecapSound {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null; // current music; replaced on every restart
  private timer: number | null = null;
  private wanted = false; // the viewer is open and would like music
  private custom: AudioBuffer | null = null;
  customName = '';
  settings = initialSettings();

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AC: typeof AudioContext | undefined =
      typeof window !== 'undefined' ? window.AudioContext || (window as any).webkitAudioContext : undefined;
    if (!AC) return null;
    try {
      this.ctx = new AC();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.ctx?.suspend().catch(() => {});
        else this.ctx?.resume().catch(() => {});
      });
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  isEnabled(): boolean {
    return this.settings.enabled;
  }

  /** Call from a user gesture (click / tap). */
  unlock() {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  update(patch: Partial<SoundSettings>) {
    const prev = this.settings;
    this.settings = { ...prev, ...patch };
    const s = this.settings;
    write(KEYS.on, s.enabled ? 'on' : 'off');
    if (s.track !== 'custom') write(KEYS.track, s.track); // an uploaded file only lasts for this visit
    write(KEYS.volume, String(s.volume));
    write(KEYS.effects, s.effects ? 'on' : 'off');
    if (s.enabled !== prev.enabled || s.track !== prev.track) this.restart();
    else if (this.bus && this.ctx) this.bus.gain.setTargetAtTime(gainFor(s.track, s.volume), this.ctx.currentTime, 0.05);
  }

  /** Use an audio file from the visitor's device. It is decoded locally and never uploaded. */
  async loadCustom(file: File): Promise<void> {
    const ctx = this.ensure();
    if (!ctx) throw new Error('Audio is not supported');
    this.custom = await ctx.decodeAudioData(await file.arrayBuffer());
    this.customName = file.name;
    this.update({ track: 'custom', enabled: true });
    this.restart();
  }

  startAmbient() {
    this.wanted = true;
    if (!this.bus) this.play();
  }

  stopAmbient() {
    this.wanted = false;
    this.silence();
  }

  private restart() {
    this.silence();
    if (this.wanted) this.play();
  }

  private play() {
    if (!this.settings.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    this.unlock();
    const bus = ctx.createGain();
    bus.gain.value = gainFor(this.settings.track, this.settings.volume);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    bus.connect(limiter).connect(ctx.destination);
    this.bus = bus;

    const { track } = this.settings;
    if (track === 'custom') {
      if (!this.custom) return;
      const src = ctx.createBufferSource();
      src.buffer = this.custom;
      src.loop = true;
      src.connect(bus);
      src.start();
      return;
    }
    const loop = getLoop(track);
    let bar = 0;
    let next = ctx.currentTime + 0.08;
    const tick = () => {
      if (ctx.state !== 'running') return;
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05; // skip missed time, don't pile up notes
      while (next < ctx.currentTime + 1.5) {
        loop.schedule(ctx, bus, bar++, next);
        next += loop.barSec;
      }
    };
    tick();
    this.timer = window.setInterval(tick, 200);
  }

  private silence() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const bus = this.bus;
    this.bus = null;
    if (!bus || !this.ctx) return;
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    window.setTimeout(() => bus.disconnect(), 500);
  }

  private effect(fn: (ctx: AudioContext) => void) {
    const ctx = this.ctx;
    if (!this.settings.enabled || !this.settings.effects || !ctx || ctx.state !== 'running') return;
    fn(ctx);
  }

  chime() {
    this.effect((c) => chimeAt(c, c.destination, c.currentTime));
  }

  whoosh() {
    this.effect((c) => whooshAt(c, c.destination, c.currentTime));
  }

  /**
   * Renders the soundtrack for a video of `duration` seconds using the current settings.
   * Returns null when sound is switched off.
   */
  async renderSoundtrack(duration: number, whooshes: number[], chimes: number[]): Promise<AudioBuffer | null> {
    const { enabled, track, volume, effects } = this.settings;
    if (!enabled || (volume === 0 && !effects)) return null;
    const rate = 48_000;
    const ctx = new OfflineAudioContext(2, Math.ceil(duration * rate), rate);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.connect(ctx.destination);

    const music = ctx.createGain();
    const level = gainFor(track, volume);
    music.gain.setValueAtTime(level, 0);
    music.gain.setValueAtTime(level, Math.max(0, duration - 1.5));
    music.gain.linearRampToValueAtTime(0, duration);
    music.connect(limiter);

    if (track === 'custom') {
      if (this.custom) {
        const src = ctx.createBufferSource();
        src.buffer = this.custom;
        src.loop = true;
        src.connect(music);
        src.start(0);
      }
    } else {
      const loop = getLoop(track);
      for (let bar = 0; bar * loop.barSec < duration; bar++) loop.schedule(ctx, music, bar, bar * loop.barSec);
    }
    if (effects) {
      whooshes.forEach((t) => whooshAt(ctx, limiter, t));
      chimes.forEach((t) => chimeAt(ctx, limiter, t));
    }
    return ctx.startRendering();
  }
}

export const recapSound = new RecapSound();
