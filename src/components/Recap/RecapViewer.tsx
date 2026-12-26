import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Share2, Link2, Check, Archive, RotateCcw, Volume2, VolumeX, Film } from 'lucide-react';
import type { RecapStats } from '../../types/index.ts';
import {
  SLIDE_H, SLIDE_W, buildSlides, drawSlide, loadAvatar, milestoneFor, slideToBlob,
} from '../../services/recapSlides.ts';
import { canRecordVideo, recordRecapVideo } from '../../services/recapVideo.ts';
import { recapSound } from '../../services/recapSound.ts';

interface RecapViewerProps {
  stats: RecapStats;
  onReset: () => void;
  /** Ask the page to fire confetti (big = full burst). */
  onCelebrate?: (big: boolean) => void;
}

const ANIM_MS = 1300;

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const RecapViewer: React.FC<RecapViewerProps> = ({ stats, onReset, onCelebrate }) => {
  const slides = useMemo(() => buildSlides(stats), [stats]);
  const [index, setIndex] = useState(0);
  const [avatar, setAvatar] = useState<HTMLImageElement | null>(null);
  const [fontTick, setFontTick] = useState(0);
  const [busy, setBusy] = useState<null | 'one' | 'all' | 'share' | 'video'>(null);
  const [videoPct, setVideoPct] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => recapSound.isEnabled());
  const [pillKey, setPillKey] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startX = useRef<number | null>(null);
  const dir = useRef<'next' | 'prev'>('next');
  const firstRender = useRef(true);
  const milestone = useMemo(() => milestoneFor(slides[index] ?? slides[0], stats), [slides, index, stats]);

  const shareUrl = `${window.location.origin}/?recap=${encodeURIComponent(stats.login)}&year=${stats.year}`;
  const shareText = `My ${stats.year} on GitHub: ${stats.total.toLocaleString()} contributions, ${stats.activeDays} active days. Get your DropGit Recap:`;
  const filePrefix = `${stats.login}-${stats.year}-github-recap`;

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Reset when a new recap is generated
  useEffect(() => setIndex(0), [stats]);

  // Ambient sound lives exactly as long as the viewer
  useEffect(() => {
    recapSound.startAmbient();
    return () => recapSound.stopAmbient();
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    recapSound.setEnabled(next);
    if (next) {
      recapSound.unlock();
      recapSound.startAmbient();
    }
  };

  // Avatar (CORS-enabled so the canvas stays exportable)
  useEffect(() => {
    let alive = true;
    loadAvatar(stats.avatarUrl).then((img) => alive && setAvatar(img));
    return () => { alive = false; };
  }, [stats.avatarUrl]);

  // Make sure the web font is ready before painting, then repaint once
  useEffect(() => {
    let alive = true;
    const fonts = (document as any).fonts;
    if (fonts?.load) {
      Promise.all([
        fonts.load('800 64px "Plus Jakarta Sans"'),
        fonts.load('600 32px "Plus Jakarta Sans"'),
      ]).catch(() => {}).finally(() => alive && setFontTick((t) => t + 1));
    }
    return () => { alive = false; };
  }, []);

  // Animate each slide in (counts up, bars grow, items stagger); exports always render the final frame.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const slide = slides[index];
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      drawSlide(ctx, slide, stats, avatar, 1);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / ANIM_MS);
      drawSlide(ctx, slide, stats, avatar, t);
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [index, slides, stats, avatar, fontTick]);

  // Whoosh + milestone call-out on slide change
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
    } else {
      recapSound.whoosh();
    }
    if (!milestone) return;
    const timer = window.setTimeout(() => {
      setPillKey((k) => k + 1);
      if (milestone.big) {
        onCelebrate?.(true);
        recapSound.chime();
      }
    }, 650);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, stats]);

  const go = useCallback((d: number) => {
    dir.current = d > 0 ? 'next' : 'prev';
    setIndex((i) => Math.min(slides.length - 1, Math.max(0, i + d)));
  }, [slides.length]);

  const jump = (i: number) => {
    dir.current = i >= index ? 'next' : 'prev';
    setIndex(i);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const downloadOne = async () => {
    setBusy('one');
    try {
      const blob = await slideToBlob(slides[index], stats, avatar);
      saveBlob(blob, `${filePrefix}-${index + 1}-${slides[index].id}.png`);
    } catch {
      flash('Could not render the slide');
    } finally {
      setBusy(null);
    }
  };

  const downloadAll = async () => {
    setBusy('all');
    try {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (let i = 0; i < slides.length; i++) {
        const blob = await slideToBlob(slides[i], stats, avatar);
        zip.file(`${filePrefix}-${String(i + 1).padStart(2, '0')}-${slides[i].id}.png`, blob);
      }
      saveBlob(await zip.generateAsync({ type: 'blob' }), `${filePrefix}.zip`);
    } catch {
      flash('Could not build the ZIP');
    } finally {
      setBusy(null);
    }
  };

  const downloadVideo = async () => {
    setBusy('video');
    setVideoPct(0);
    try {
      const { blob, ext } = await recordRecapVideo(slides, stats, avatar, (f) => setVideoPct(Math.round(f * 100)));
      saveBlob(blob, `${filePrefix}.${ext}`);
      flash('Video saved');
    } catch {
      flash('Your browser could not record the video');
    } finally {
      setBusy(null);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      flash('Link copied');
    } catch {
      flash(shareUrl);
    }
  };

  const share = async () => {
    setBusy('share');
    try {
      const blob = await slideToBlob(slides[index], stats, avatar);
      const file = new File([blob], `${filePrefix}-${index + 1}.png`, { type: 'image/png' });
      const nav = navigator as any;
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: `${stats.year} GitHub Recap`, text: `${shareText} ${shareUrl}` });
      } else if (nav.share) {
        await nav.share({ title: `${stats.year} GitHub Recap`, text: shareText, url: shareUrl });
      } else {
        saveBlob(blob, file.name);
        await copyLink();
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') flash('Sharing is not available here');
    } finally {
      setBusy(null);
    }
  };

  const tweetHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;

  return (
    <div className="animate-in fade-in slide-in-from-bottom-3 duration-300">
      {/* Slide stage */}
      <div
        className="relative mx-auto select-none"
        style={{ width: 'min(100%, 460px, calc((100dvh - 300px) * 0.8))', minWidth: 'min(100%, 280px)' }}
      >
        {/* Soft accent glow that follows the current slide */}
        <div
          aria-hidden="true"
          className="absolute -inset-6 -z-10 rounded-[48px] blur-3xl opacity-40 transition-colors duration-700"
          style={{ background: `radial-gradient(circle at 50% 40%, ${slides[index].accent}, transparent 70%)` }}
        />

        <div
          key={index}
          className={`rounded-[28px] overflow-hidden shadow-2xl ring-1 ring-black/10 dark:ring-white/10 bg-neutral-900 touch-pan-y ${
            dir.current === 'next' ? 'recap-in-next' : 'recap-in-prev'
          }`}
          onPointerDown={(e) => { startX.current = e.clientX; }}
          onPointerUp={(e) => {
            if (startX.current === null) return;
            const dx = e.clientX - startX.current;
            startX.current = null;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          }}
          onPointerCancel={() => { startX.current = null; }}
        >
          <canvas
            ref={canvasRef}
            width={SLIDE_W}
            height={SLIDE_H}
            role="img"
            aria-label={`${slides[index].title} slide, ${index + 1} of ${slides.length}`}
            className="block w-full h-auto"
            style={{ aspectRatio: `${SLIDE_W} / ${SLIDE_H}` }}
          />
        </div>

        {/* Milestone pop-up */}
        {milestone && pillKey > 0 && (
          <div
            key={`${index}-${pillKey}`}
            role="status"
            className="recap-pill pointer-events-none absolute left-1/2 top-4 z-10 max-w-[90%] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-neutral-900 text-sm font-extrabold shadow-xl ring-1 ring-black/10"
          >
            <span aria-hidden="true" className="text-lg">{milestone.emoji}</span>
            <span className="truncate">{milestone.text}</span>
          </div>
        )}

        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Mute sound' : 'Turn sound on'}
          className="absolute right-3 bottom-3 w-10 h-10 rounded-full bg-black/45 text-white backdrop-blur flex items-center justify-center hover:bg-black/65 transition-colors"
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => go(-1)}
          disabled={index === 0}
          aria-label="Previous slide"
          className="absolute left-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/45 text-white backdrop-blur flex items-center justify-center disabled:opacity-0 transition-opacity hover:bg-black/65"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={index === slides.length - 1}
          aria-label="Next slide"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/45 text-white backdrop-blur flex items-center justify-center disabled:opacity-0 transition-opacity hover:bg-black/65"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Dots */}
      <div className="flex items-center justify-center gap-1 mt-4" role="tablist" aria-label="Slides">
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={`${s.title} (${i + 1} of ${slides.length})`}
            onClick={() => jump(i)}
            className="h-6 px-1 flex items-center"
          >
            <span
              className={`block h-1.5 rounded-full transition-all ${
                i === index ? 'w-6 bg-neutral-900 dark:bg-white' : 'w-1.5 bg-neutral-300 dark:bg-neutral-700'
              }`}
            />
          </button>
        ))}
      </div>

      {/* Actions */}
      <div className="mt-5 grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-center gap-2.5 max-w-xl mx-auto">
        <button
          type="button"
          onClick={share}
          disabled={busy !== null}
          className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-5 min-h-[46px] text-sm font-semibold text-white dark:text-black bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-100 disabled:opacity-60 rounded-xl shadow-sm active:scale-95 transition-all"
        >
          <Share2 className="w-4 h-4" />
          <span>{busy === 'share' ? 'Preparing…' : 'Share this slide'}</span>
        </button>
        <button
          type="button"
          onClick={downloadOne}
          disabled={busy !== null}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[46px] text-sm font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-60 rounded-xl text-neutral-800 dark:text-neutral-200 transition-colors"
        >
          <Download className="w-4 h-4" />
          <span>{busy === 'one' ? 'Saving…' : 'Save slide'}</span>
        </button>
        <button
          type="button"
          onClick={downloadAll}
          disabled={busy !== null}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[46px] text-sm font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-60 rounded-xl text-neutral-800 dark:text-neutral-200 transition-colors"
        >
          <Archive className="w-4 h-4" />
          <span>{busy === 'all' ? 'Building ZIP…' : `Save all ${slides.length}`}</span>
        </button>
        {canRecordVideo() && (
          <button
            type="button"
            onClick={downloadVideo}
            disabled={busy !== null}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[46px] text-sm font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-60 rounded-xl text-neutral-800 dark:text-neutral-200 transition-colors"
          >
            <Film className="w-4 h-4" />
            <span>{busy === 'video' ? `Recording ${videoPct}%` : 'Save as video'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={copyLink}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[46px] text-sm font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-black/5 dark:hover:bg-white/5 rounded-xl text-neutral-800 dark:text-neutral-200 transition-colors"
        >
          <Link2 className="w-4 h-4" />
          <span>Copy link</span>
        </button>
        <a
          href={tweetHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[46px] text-sm font-medium border border-neutral-300 dark:border-neutral-700 hover:bg-black/5 dark:hover:bg-white/5 rounded-xl text-neutral-800 dark:text-neutral-200 transition-colors"
        >
          <span>Post on X</span>
        </a>
        <button
          type="button"
          onClick={onReset}
          className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 min-h-[46px] text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white rounded-xl transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          <span>New recap</span>
        </button>
      </div>

      {busy === 'video' && (
        <p className="mt-3 text-center text-xs text-neutral-500 dark:text-neutral-400">
          Recording your recap in real time. Keep this tab open until it finishes.
        </p>
      )}

      <div aria-live="polite" className="h-8 mt-3 text-center">
        {toast && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 max-w-full truncate">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{toast}</span>
          </span>
        )}
      </div>
    </div>
  );
};
