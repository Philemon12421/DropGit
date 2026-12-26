import type { RecapStats } from '../types/index.ts';
import { SLIDE_H, SLIDE_W, drawSlide, milestoneFor, type Slide } from './recapSlides.ts';
import { recapSound } from './recapSound.ts';

// Builds one video from every slide, with the soundtrack, entirely in the browser.
// Preferred path: WebCodecs, which encodes frame by frame. Each frame has its own timestamp, so a
// slow phone or a background tab makes the export take longer but can never drop a slide.
// Fallback (no WebCodecs): MediaRecorder in real time, paused while the tab is hidden.

const FPS = 30;

const seconds = (s: Slide) => (s.animMs + s.holdMs) / 1000;
/** When each slide begins, in seconds; the extra last entry is the length of the video. */
const startTimes = (slides: Slide[]) => slides.reduce((all, s) => [...all, all[all.length - 1] + seconds(s)], [0]);

export interface VideoResult { blob: Blob; ext: string; hasAudio: boolean }

export function canRecordVideo(): boolean {
  if (typeof VideoEncoder !== 'undefined') return true;
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';
}

/** Draws frame number `f` of the whole video. */
function paint(ctx: CanvasRenderingContext2D, f: number, slides: Slide[], stats: RecapStats, avatar: HTMLImageElement | null) {
  const starts = startTimes(slides);
  let i = 0;
  while (i < slides.length - 1 && f / FPS >= starts[i + 1] - 1e-6) i++;
  const time = Math.max(0, f / FPS - starts[i]);
  drawSlide(ctx, slides[i], stats, avatar, Math.min(1, (time * 1000) / slides[i].animMs), time);
}

function soundtrack(slides: Slide[], stats: RecapStats) {
  const starts = startTimes(slides);
  const chimes = slides.flatMap((s, i) =>
    s.occasion ? [starts[i] + 0.4] : milestoneFor(s, stats)?.big ? [starts[i] + 0.65] : []
  );
  return recapSound.renderSoundtrack(starts[slides.length], starts.slice(1, slides.length), chimes);
}

function slice(src: AudioBuffer, from: number, length: number): AudioBuffer {
  const out = new AudioBuffer({ length, numberOfChannels: src.numberOfChannels, sampleRate: src.sampleRate });
  for (let c = 0; c < src.numberOfChannels; c++) out.copyToChannel(src.getChannelData(c).subarray(from, from + length), c);
  return out;
}

/** Resolves null when this browser cannot encode the video (and audio, if wanted) with WebCodecs. */
async function encodeWithWebCodecs(
  canvas: HTMLCanvasElement,
  draw: (f: number) => void,
  frames: number,
  audio: AudioBuffer | null,
  onProgress?: (fraction: number) => void
): Promise<VideoResult | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const mb = await import('mediabunny');
  const size = { width: SLIDE_W, height: SLIDE_H, bitrate: 6_000_000 };
  const audioOpts = audio ? { numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate, bitrate: 160_000 } : null;

  // MP4 (H.264 + AAC) plays almost everywhere; WebM is the backup.
  let mp4 = await mb.canEncodeVideo('avc', size);
  if (mp4 && audioOpts && !(await mb.canEncodeAudio('aac', audioOpts))) {
    try {
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
      registerAacEncoder();
      mp4 = await mb.canEncodeAudio('aac', audioOpts);
    } catch {
      mp4 = false;
    }
  }
  let videoCodec: 'avc' | 'vp9' | 'vp8' = 'avc';
  if (!mp4) {
    const webm = await mb.getFirstEncodableVideoCodec(['vp9', 'vp8'], size);
    if (!webm || (audioOpts && !(await mb.canEncodeAudio('opus', audioOpts)))) return null;
    videoCodec = webm as 'vp9' | 'vp8';
  }

  const target = new mb.BufferTarget();
  const output = new mb.Output({
    format: mp4 ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(),
    target,
  });
  const video = new mb.CanvasSource(canvas, { codec: videoCodec, bitrate: size.bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: FPS });
  const sound = audio ? new mb.AudioBufferSource({ codec: mp4 ? 'aac' : 'opus', bitrate: 160_000 }) : null;
  if (sound) output.addAudioTrack(sound);

  try {
    await output.start();
    let written = 0; // audio samples added so far
    for (let f = 0; f < frames; f++) {
      // keep audio about one second ahead of video so the two tracks interleave
      if (audio && sound && written < audio.length && written / audio.sampleRate <= f / FPS + 1) {
        const n = Math.min(audio.sampleRate, audio.length - written);
        await sound.add(slice(audio, written, n));
        written += n;
      }
      draw(f);
      await video.add(f / FPS, 1 / FPS);
      if (f % 10 === 0) onProgress?.(f / frames);
    }
    if (audio && sound && written < audio.length) await sound.add(slice(audio, written, audio.length - written));
    await output.finalize();
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  }
  onProgress?.(1);
  const ext = mp4 ? 'mp4' : 'webm';
  return { blob: new Blob([target.buffer!], { type: `video/${ext}` }), ext, hasAudio: !!audio };
}

function pickMime(): { mime: string; ext: string } {
  const options: [string, string][] = [
    ['video/webm;codecs=vp9,opus', 'webm'],
    ['video/webm;codecs=vp8,opus', 'webm'],
    ['video/webm', 'webm'],
    ['video/mp4', 'mp4'],
  ];
  for (const [mime, ext] of options) {
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  }
  return { mime: '', ext: 'webm' };
}

async function recordInRealTime(
  canvas: HTMLCanvasElement,
  draw: (f: number) => void,
  frames: number,
  audio: AudioBuffer | null,
  onProgress?: (fraction: number) => void
): Promise<VideoResult> {
  draw(0);
  const stream = canvas.captureStream(FPS);
  let audioCtx: AudioContext | null = null;
  let source: AudioBufferSourceNode | null = null;
  if (audio) {
    audioCtx = new AudioContext();
    await audioCtx.resume().catch(() => {});
    const dest = audioCtx.createMediaStreamDestination();
    source = audioCtx.createBufferSource();
    source.buffer = audio;
    source.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  }

  const { mime, ext } = pickMime();
  const recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Recording failed'));
  });
  recorder.start(250);
  source?.start();

  let elapsed = 0;
  let last = performance.now();
  while (elapsed < frames / FPS) {
    await new Promise((r) => setTimeout(r, 1000 / FPS));
    if (document.hidden) {
      if (recorder.state === 'recording') { recorder.pause(); await audioCtx?.suspend(); }
      last = performance.now();
      continue;
    }
    if (recorder.state === 'paused') { recorder.resume(); await audioCtx?.resume(); last = performance.now(); }
    const now = performance.now();
    elapsed += Math.min(now - last, 100) / 1000; // a stall can't skip ahead past a slide
    last = now;
    draw(Math.min(frames - 1, Math.floor(elapsed * FPS)));
    onProgress?.(Math.min(1, (elapsed * FPS) / frames));
  }
  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  await stopped;
  await audioCtx?.close();
  return { blob: new Blob(chunks, { type: mime ? mime.split(';')[0] : 'video/webm' }), ext, hasAudio: !!audio };
}

export async function recordRecapVideo(
  slides: Slide[],
  stats: RecapStats,
  avatar: HTMLImageElement | null,
  onProgress?: (fraction: number) => void
): Promise<VideoResult> {
  if (!canRecordVideo()) throw new Error('Video export is not supported in this browser');

  const canvas = document.createElement('canvas');
  canvas.width = SLIDE_W;
  canvas.height = SLIDE_H;
  const ctx = canvas.getContext('2d')!;
  await document.fonts?.ready;

  const draw = (f: number) => paint(ctx, f, slides, stats, avatar);
  const frames = Math.round(startTimes(slides)[slides.length] * FPS);
  const audio = await soundtrack(slides, stats);

  try {
    const result = await encodeWithWebCodecs(canvas, draw, frames, audio, onProgress);
    if (result) return result;
  } catch (err) {
    console.warn('WebCodecs export failed, recording in real time instead', err);
  }
  return recordInRealTime(canvas, draw, frames, audio, onProgress);
}
