import type { RecapStats } from '../types/index.ts';
import { SLIDE_H, SLIDE_W, drawSlide, type Slide } from './recapSlides.ts';

// Records every slide, animating in one after another, into a single video file.
// Runs entirely in the browser (canvas.captureStream + MediaRecorder), so nothing is uploaded.

const ANIM_MS = 1300; // same entrance animation as the on-screen viewer
const HOLD_MS = 2600; // how long each slide stays on screen after it animates in

export function canRecordVideo(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';
}

function pickMime(): { mime: string; ext: string } {
  const options: [string, string][] = [
    ['video/mp4;codecs=avc1.42E01E', 'mp4'],
    ['video/mp4', 'mp4'],
    ['video/webm;codecs=vp9', 'webm'],
    ['video/webm;codecs=vp8', 'webm'],
    ['video/webm', 'webm'],
  ];
  for (const [mime, ext] of options) {
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  }
  return { mime: '', ext: 'webm' };
}

export async function recordRecapVideo(
  slides: Slide[],
  stats: RecapStats,
  avatar: HTMLImageElement | null,
  onProgress?: (fraction: number) => void
): Promise<{ blob: Blob; ext: string }> {
  if (!canRecordVideo()) throw new Error('Video recording is not supported in this browser');

  const canvas = document.createElement('canvas');
  canvas.width = SLIDE_W;
  canvas.height = SLIDE_H;
  const ctx = canvas.getContext('2d')!;
  drawSlide(ctx, slides[0], stats, avatar, 0);

  const { mime, ext } = pickMime();
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    ...(mime ? { mimeType: mime } : {}),
    videoBitsPerSecond: 6_000_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Recording failed'));
  });

  const per = ANIM_MS + HOLD_MS;
  const total = per * slides.length;
  recorder.start(250);
  const t0 = performance.now();

  await new Promise<void>((resolve) => {
    const frame = (now: number) => {
      const elapsed = Math.max(0, now - t0); // rAF timestamps can precede t0 by a frame
      if (elapsed >= total) return resolve();
      const i = Math.min(slides.length - 1, Math.floor(elapsed / per));
      const local = elapsed - i * per;
      drawSlide(ctx, slides[i], stats, avatar, Math.min(1, local / ANIM_MS));
      onProgress?.(elapsed / total);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

  // leave the last slide fully drawn for the final frames
  drawSlide(ctx, slides[slides.length - 1], stats, avatar, 1);
  await new Promise((r) => setTimeout(r, 300));
  recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  await stopped;
  onProgress?.(1);
  return { blob: new Blob(chunks, { type: mime ? mime.split(';')[0] : 'video/webm' }), ext };
}
