// Every track is synthesised here, so there are no audio files to host or license.
// Melodies are either original or public domain ("Jingle Bells", "We Wish You a Merry Christmas").
// The same scheduling code drives live playback (AudioContext) and the video export
// (OfflineAudioContext), so a downloaded video sounds like the page does.

export type TrackId = 'christmas' | 'carol' | 'pop' | 'afrobeats' | 'drill' | 'lofi' | 'chiptune' | 'ambient' | 'custom';

export const TRACKS: { id: TrackId; label: string }[] = [
  { id: 'christmas', label: '🎄 Jingle Bells' },
  { id: 'carol', label: '🎅 We Wish You a Merry Christmas' },
  { id: 'pop', label: '✨ Bright pop' },
  { id: 'afrobeats', label: '🌴 Afrobeats bounce' },
  { id: 'drill', label: '🔥 Drill' },
  { id: 'lofi', label: '☕ Lo-fi chill' },
  { id: 'chiptune', label: '👾 Chiptune' },
  { id: 'ambient', label: '🌙 Calm ambient' },
];

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

interface ToneOpts {
  type?: OscillatorType;
  peak?: number;
  attack?: number;
  cutoff?: number;
  glideTo?: number; // midi note to slide to
}

function tone(ctx: BaseAudioContext, out: AudioNode, midi: number, at: number, dur: number, o: ToneOpts = {}) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(hz(midi), at);
  if (o.glideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(hz(o.glideTo), at + dur * 0.8);
  const attack = o.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(o.peak ?? 0.1, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(dur, attack + 0.02));
  let head: AudioNode = osc;
  if (o.cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.cutoff;
    osc.connect(f);
    head = f;
  }
  head.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + Math.max(dur, attack + 0.02) + 0.02);
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function noise(ctx: BaseAudioContext, out: AudioNode, at: number, dur: number, peak: number, freq: number, type: BiquadFilterType = 'highpass', sweepTo?: number) {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buf);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, at);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at);
  src.stop(at + dur + 0.02);
}

// ── instruments ──
type C = BaseAudioContext;
const kick = (c: C, o: AudioNode, at: number, peak = 0.5) => tone(c, o, 45, at, 0.22, { peak, attack: 0.004, glideTo: 24 });
const snare = (c: C, o: AudioNode, at: number, peak = 0.16) => { noise(c, o, at, 0.16, peak, 1800, 'bandpass'); tone(c, o, 55, at, 0.09, { type: 'triangle', peak: peak * 0.6 }); };
const clap = (c: C, o: AudioNode, at: number, peak = 0.14) => [0, 0.012, 0.026].forEach((d) => noise(c, o, at + d, 0.09, peak, 1300, 'bandpass'));
const hat = (c: C, o: AudioNode, at: number, peak = 0.05, dur = 0.04) => noise(c, o, at, dur, peak, 7500);
const sleigh = (c: C, o: AudioNode, at: number, peak = 0.05) => [0, 0.022, 0.047].forEach((d) => noise(c, o, at + d, 0.07, peak, 9000, 'bandpass'));
const bell = (c: C, o: AudioNode, midi: number, at: number, dur: number, peak = 0.11) => {
  tone(c, o, midi, at, Math.max(0.7, dur * 1.8), { peak });
  tone(c, o, midi + 19, at, 0.45, { peak: peak * 0.25 });
  tone(c, o, midi + 28, at, 0.2, { peak: peak * 0.12 });
};
const pad = (c: C, o: AudioNode, notes: number[], at: number, dur: number, peak = 0.028, cutoff = 1400) =>
  notes.forEach((n) => tone(c, o, n, at, dur, { type: 'sawtooth', peak, attack: Math.min(0.25, dur / 4), cutoff }));

interface Song {
  bpm: number;
  bars: number; // length of one loop, 4 beats per bar
  /** Schedule bar `i` (0-based within the loop) starting at `at`; `b` is one beat in seconds. */
  bar: (ctx: C, out: AudioNode, i: number, at: number, b: number) => void;
}

/** A melody written as [midi, beats] pairs (midi 0 = rest), split into 4-beat bars. */
function toBars(melody: [number, number][]): [number, number, number][][] {
  const bars: [number, number, number][][] = [];
  let beat = 0;
  for (const [m, len] of melody) {
    const i = Math.floor(beat / 4 + 1e-6);
    (bars[i] ||= []).push([m, beat % 4, len]);
    beat += len;
  }
  return bars;
}

const q = (m: number): [number, number] => [m, 1];
const e = (m: number): [number, number] => [m, 0.5];
const h = (m: number): [number, number] => [m, 2];

const JINGLE = toBars([
  q(76), q(76), h(76), q(76), q(76), h(76), q(76), q(79), [72, 1.5], e(74), [76, 4],
  q(77), q(77), [77, 1.5], e(77), q(77), q(76), q(76), e(76), e(76), q(76), q(74), q(74), q(76), h(74), h(79),
  q(76), q(76), h(76), q(76), q(76), h(76), q(76), q(79), [72, 1.5], e(74), [76, 4],
  q(77), q(77), [77, 1.5], e(77), q(77), q(76), q(76), e(76), e(76), q(79), q(79), q(77), q(74), [72, 4],
]);
const JINGLE_CHORDS = 'C C C C F C D G C C C C F C G C'.split(' ');

// 3/4 carol, fitted into the 4-beat grid by treating each 3-beat measure as its own "bar".
const WISH: [number, number][] = [
  q(72), e(72), e(74), e(72), e(71), q(69), q(69), q(69), q(74), e(74), e(76), e(74), e(72),
  q(71), q(67), q(67), q(76), e(76), e(77), e(76), e(74), q(72), q(69), e(67), e(67), q(69), q(74), q(71), h(72), q(0),
];
const WISH_CHORDS = 'F F Bb Bb G G C A Dm G C'.split(' ');

const CHORD: Record<string, number[]> = {
  C: [60, 64, 67], F: [60, 65, 69], D: [62, 66, 69], G: [59, 62, 67], A: [61, 64, 69],
  Dm: [62, 65, 69], Am: [60, 64, 69], Bb: [62, 65, 70], Em: [59, 64, 67],
};
const ROOT: Record<string, number> = { C: 36, F: 41, D: 38, G: 43, A: 45, Dm: 38, Am: 45, Bb: 46, Em: 40 };

const SONGS: Record<Exclude<TrackId, 'custom'>, Song> = {
  christmas: {
    bpm: 132,
    bars: JINGLE.length,
    bar(c, o, i, at, b) {
      const ch = JINGLE_CHORDS[i];
      JINGLE[i].forEach(([m, beat, len]) => bell(c, o, m, at + beat * b, len * b));
      for (let k = 0; k < 8; k++) sleigh(c, o, at + k * 0.5 * b, k % 2 ? 0.03 : 0.055);
      [0, 2].forEach((k) => { kick(c, o, at + k * b, 0.28); tone(c, o, ROOT[ch] + (k ? 7 : 0), at + k * b, b * 0.9, { type: 'triangle', peak: 0.14 }); });
      [1, 3].forEach((k) => CHORD[ch].forEach((n) => tone(c, o, n, at + k * b, b * 0.6, { type: 'triangle', peak: 0.035 })));
    },
  },
  carol: {
    bpm: 140,
    bars: WISH_CHORDS.length,
    bar(c, o, i, at, b) {
      const ch = WISH_CHORDS[i];
      let beat = 0;
      for (const [m, len] of WISH) {
        // the first note is a one-beat pickup, so bar i covers beats 1+3i .. 4+3i
        const rel = beat - 1 - i * 3;
        if (m && ((rel >= -1e-6 && rel < 3 - 1e-6) || (i === 0 && beat === 0))) bell(c, o, m, at + Math.max(0, rel + (i === 0 ? 1 : 0)) * b, len * b);
        beat += len;
      }
      const lead = i === 0 ? b : 0;
      tone(c, o, ROOT[ch], at + lead, b * 1.4, { type: 'triangle', peak: 0.15 });
      for (let k = 1; k < 3; k++) {
        CHORD[ch].forEach((n) => tone(c, o, n, at + lead + k * b, b * 0.7, { type: 'triangle', peak: 0.035 }));
        sleigh(c, o, at + lead + k * b);
      }
    },
  },
  pop: {
    bpm: 104,
    bars: 8,
    bar(c, o, i, at, b) {
      const ch = ['C', 'G', 'Am', 'F'][i % 4];
      const hook = [[76, 0], [79, 0.75], [81, 1.5], [79, 2.5], [76, 3], [74, 3.5]];
      pad(c, o, CHORD[ch], at, b * 4);
      [0, 1.5, 2.5].forEach((k) => tone(c, o, ROOT[ch], at + k * b, b * 0.8, { type: 'triangle', peak: 0.18 }));
      [0, 2, 2.5].forEach((k) => kick(c, o, at + k * b));
      [1, 3].forEach((k) => clap(c, o, at + k * b));
      for (let k = 0; k < 8; k++) hat(c, o, at + k * 0.5 * b);
      if (i >= 2) hook.forEach(([m, k]) => tone(c, o, i % 2 ? m - 2 : m, at + k * b, b * 0.6, { type: 'triangle', peak: 0.09 }));
      else CHORD[ch].forEach((n, k) => tone(c, o, n + 12, at + k * 0.5 * b, b, { peak: 0.06 }));
    },
  },
  afrobeats: {
    bpm: 102,
    bars: 4,
    bar(c, o, i, at, b) {
      const ch = ['Am', 'F', 'C', 'G'][i];
      [0, 1, 2, 3].forEach((k) => kick(c, o, at + k * b, 0.34));
      [0.75, 1.5, 2.75, 3.5].forEach((k) => snare(c, o, at + k * b, 0.09));
      for (let k = 0; k < 16; k++) hat(c, o, at + k * 0.25 * b, k % 4 === 2 ? 0.05 : 0.022, 0.03);
      [0, 0.75, 1.5, 2.5, 3.25].forEach((k, n) => tone(c, o, ROOT[ch] + (n === 4 ? 7 : 0), at + k * b, b * 0.55, { peak: 0.24 }));
      [0.5, 1.25, 2, 2.75, 3.5].forEach((k, n) => tone(c, o, CHORD[ch][n % 3] + 12, at + k * b, b * 0.45, { type: 'triangle', peak: 0.085, cutoff: 2500 }));
      pad(c, o, CHORD[ch], at, b * 4, 0.014, 900);
    },
  },
  drill: {
    bpm: 142,
    bars: 4,
    bar(c, o, i, at, b) {
      const root = [38, 38, 34, 36][i];
      kick(c, o, at, 0.42); kick(c, o, at + 1.75 * b, 0.34); kick(c, o, at + 2.5 * b, 0.34);
      snare(c, o, at + 2 * b); if (i % 2) snare(c, o, at + 3.5 * b, 0.11);
      [0, 0.75, 1.5, 2, 2.75, 3.25, 3.5].forEach((k) => hat(c, o, at + k * b, 0.045));
      tone(c, o, root, at, b * 1.7, { peak: 0.3 });
      tone(c, o, root, at + 1.75 * b, b * 2, { peak: 0.28, glideTo: i % 2 ? root + 5 : root - 2 });
      [[74, 0], [77, 1], [76, 1.5], [69, 2.5], [72, 3]].forEach(([m, k]) => bell(c, o, i === 2 ? m - 4 : m, at + k * b, b * 0.5, 0.045));
    },
  },
  lofi: {
    bpm: 76,
    bars: 4,
    bar(c, o, i, at, b) {
      const chord = [[62, 65, 69, 72], [59, 65, 69, 71], [60, 64, 67, 71], [60, 64, 67, 69]][i];
      chord.forEach((n, k) => tone(c, o, n, at + k * 0.03, b * 3.6, { type: 'triangle', peak: 0.055, cutoff: 1100 }));
      tone(c, o, [38, 43, 36, 45][i], at, b * 2.5, { peak: 0.2 });
      kick(c, o, at, 0.3); kick(c, o, at + 2.5 * b, 0.25);
      [1, 3].forEach((k) => snare(c, o, at + k * b, 0.08));
      for (let k = 0; k < 8; k++) hat(c, o, at + (k * 0.5 + (k % 2) * 0.08) * b, 0.025);
    },
  },
  chiptune: {
    bpm: 140,
    bars: 4,
    bar(c, o, i, at, b) {
      const ch = ['C', 'Am', 'F', 'G'][i];
      for (let k = 0; k < 16; k++) tone(c, o, CHORD[ch][k % 3] + (k % 8 > 3 ? 24 : 12), at + k * 0.25 * b, b * 0.22, { type: 'square', peak: 0.032 });
      for (let k = 0; k < 8; k++) tone(c, o, ROOT[ch] + (k % 2 ? 12 : 0), at + k * 0.5 * b, b * 0.4, { type: 'square', peak: 0.055, cutoff: 1200 });
      [0, 2].forEach((k) => kick(c, o, at + k * b, 0.3));
      [1, 3].forEach((k) => noise(c, o, at + k * b, 0.09, 0.09, 3000));
    },
  },
  ambient: {
    bpm: 60,
    bars: 4,
    bar(c, o, i, at, b) {
      const chord = [[48, 55, 64, 71, 74], [45, 52, 60, 67, 71], [41, 53, 57, 64, 67], [43, 50, 59, 62, 69]][i];
      chord.forEach((n) => tone(c, o, n, at, b * 4.6, { type: 'triangle', peak: 0.05, attack: 1.2, cutoff: 900 }));
      bell(c, o, [88, 84, 81, 86][i], at + 2 * b, b, 0.035);
    },
  },
};

export interface Loop {
  barSec: number;
  bars: number;
  schedule: (ctx: BaseAudioContext, out: AudioNode, bar: number, at: number) => void;
}

export function getLoop(id: Exclude<TrackId, 'custom'>): Loop {
  const song = SONGS[id];
  const beat = 60 / song.bpm;
  const beatsPerBar = id === 'carol' ? 3 : 4;
  return {
    barSec: beatsPerBar * beat,
    bars: song.bars,
    schedule: (ctx, out, bar, at) => song.bar(ctx, out, bar % song.bars, at, beat),
  };
}

export function whooshAt(ctx: BaseAudioContext, out: AudioNode, at: number) {
  noise(ctx, out, at, 0.22, 0.09, 500, 'bandpass', 2400);
}

export function chimeAt(ctx: BaseAudioContext, out: AudioNode, at: number) {
  [72, 76, 79, 84].forEach((m, i) => tone(ctx, out, m, at + i * 0.09, 1.1, { peak: 0.12 }));
}
