import type { RecapStats } from '../types/index.ts';
import { PALETTE, drawGreeting, occasionFor, type Occasion } from './recapGreeting.ts';
import { MONTH_NAMES, WEEKDAY_NAMES, formatDayLong } from './recapStats.ts';

// Slides are drawn straight onto a <canvas>. The same function paints the on-screen preview and the
// exported PNG, so what people see is exactly what they download and share.

export const SLIDE_W = 1080;
export const SLIDE_H = 1350;
export const SITE_HOST = 'dropgit.vercel.app';

const FONT = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// Bold, flat, multi-colour palette: deep navy, neon lime, hot pink, electric blue, violet, sunshine yellow.
const NAVY = '#0d1033';
const LIME = '#c6ff3d';
const PINK = '#ff3d9a';
const BLUE = '#2f6bff';
const VIOLET = '#7c4dff';
const YELLOW = '#ffd60a';
const ORANGE = '#ff7a3d';
const MINT = '#1fe3b4';
const WHITE = '#ffffff';

interface Pal {
  bg: string;
  blob: string; // large soft shapes behind everything
  ink: string; // main text
  muted: string; // secondary text
  accent: string; // highlight colour for the slide
  deco: string[]; // little confetti shapes in the margins
  dark: boolean;
}

const LIGHT_MUTED = 'rgba(13,16,51,0.72)';
const DARK_MUTED = 'rgba(255,255,255,0.78)';

const PALS: Record<SlideKind, Pal> = {
  intro: { bg: NAVY, blob: '#171b4d', ink: WHITE, muted: DARK_MUTED, accent: LIME, deco: [PINK, BLUE, LIME, YELLOW], dark: true },
  total: { bg: LIME, blob: '#b4f02a', ink: NAVY, muted: LIGHT_MUTED, accent: PINK, deco: [NAVY, PINK, BLUE, VIOLET], dark: false },
  monthly: { bg: VIOLET, blob: '#6a3aef', ink: WHITE, muted: DARK_MUTED, accent: LIME, deco: [LIME, PINK, YELLOW, MINT], dark: true },
  streak: { bg: PINK, blob: '#f02c88', ink: WHITE, muted: 'rgba(255,255,255,0.85)', accent: YELLOW, deco: [YELLOW, NAVY, LIME, WHITE], dark: true },
  rhythm: { bg: BLUE, blob: '#2459e6', ink: WHITE, muted: DARK_MUTED, accent: LIME, deco: [LIME, PINK, YELLOW, WHITE], dark: true },
  languages: { bg: YELLOW, blob: '#f5c800', ink: NAVY, muted: LIGHT_MUTED, accent: PINK, deco: [PINK, BLUE, NAVY, VIOLET], dark: false },
  repos: { bg: ORANGE, blob: '#f56a2b', ink: WHITE, muted: 'rgba(255,255,255,0.88)', accent: YELLOW, deco: [YELLOW, NAVY, WHITE, PINK], dark: true },
  activity: { bg: MINT, blob: '#12d1a3', ink: NAVY, muted: LIGHT_MUTED, accent: VIOLET, deco: [NAVY, PINK, VIOLET, YELLOW], dark: false },
  greeting: { bg: NAVY, blob: NAVY, ink: WHITE, muted: DARK_MUTED, accent: YELLOW, deco: [], dark: true }, // drawn by recapGreeting
  summary: { bg: NAVY, blob: '#171b4d', ink: WHITE, muted: DARK_MUTED, accent: LIME, deco: [PINK, BLUE, LIME, YELLOW], dark: true },
};

const HEAT_LIGHT = ['rgba(255,255,255,0.10)', '#3b3f8f', '#5a62d6', '#9a8cff', LIME];

export type SlideKind =
  | 'intro' | 'total' | 'monthly' | 'streak' | 'rhythm'
  | 'languages' | 'repos' | 'activity' | 'summary' | 'greeting';

export interface Slide {
  id: SlideKind;
  title: string; // short label used for alt text / thumbnails
  accent: string; // bright colour the viewer uses for its glow
  bg: [string, string];
  animMs: number; // length of the entrance animation
  holdMs: number; // how long a video stays on the slide afterwards
  occasion?: Occasion; // set on the greeting slide, which keeps moving after its entrance
}

const ANIM_MS = 1300;
const HOLD_MS = 2600;

export function buildSlides(s: RecapStats, now: Date = new Date()): Slide[] {
  const kinds: [SlideKind, string][] = [['intro', 'Intro'], ['total', 'Total contributions']];
  if (s.total > 0) {
    kinds.push(['monthly', 'Busiest month']);
    kinds.push(['streak', 'Streaks']);
    kinds.push(['rhythm', 'Weekly rhythm']);
  }
  if (s.languages.length > 0) kinds.push(['languages', 'Top languages']);
  if (s.topRepos.length > 0 && s.topRepos.some((r) => r.stars > 0)) kinds.push(['repos', 'Top repositories']);
  if (s.commits !== undefined || s.prsOpened !== undefined) kinds.push(['activity', 'Commits & pull requests']);
  kinds.push(['summary', 'Summary']);
  const slides: Slide[] = kinds.map(([id, title]) => ({
    id, title, accent: PALS[id].bg === NAVY ? LIME : PALS[id].bg, bg: [PALS[id].bg, PALS[id].blob],
    animMs: ANIM_MS, holdMs: HOLD_MS,
  }));
  const occasion = occasionFor(now);
  if (occasion) {
    slides.push({
      id: 'greeting', title: occasion.title, accent: PALETTE.hotPink, bg: [PALETTE.pink, PALETTE.violet],
      animMs: 2600, holdMs: 3800, occasion,
    });
  }
  return slides;
}

// ───────────────────────── animation helpers ─────────────────────────
// `t` runs 0 → 1 while a slide animates in on screen. Exports always render with t = 1.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const easeBack = (v: number) => {
  const c1 = 1.70158;
  const x = clamp01(v);
  return 1 + (c1 + 1) * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
/** Progress (0..1, eased) of an element that starts at `delay` and lasts `dur` within t. */
const stage = (t: number, delay: number, dur = 0.4) => easeOut((t - delay) / dur);

/** Draws `fn` faded in and sliding up, staggered by `delay`. */
function reveal(ctx: CanvasRenderingContext2D, t: number, delay: number, fn: () => void, dist = 28) {
  const e = stage(t, delay);
  if (e <= 0) return;
  ctx.save();
  ctx.globalAlpha *= e;
  ctx.translate(0, (1 - e) * dist);
  fn();
  ctx.restore();
}

function seeded(i: number) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ───────────────────────── drawing helpers ─────────────────────────

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

interface TextOpts { size: number; weight?: number; color?: string; align?: CanvasTextAlign; heavy?: boolean }

function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, o: TextOpts) {
  ctx.font = `${o.weight ?? 800} ${o.size}px ${FONT}`;
  ctx.fillStyle = o.color ?? '#fff';
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
  if (o.heavy) {
    // a thin outline in the same colour makes big numbers extra chunky
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, o.size * 0.035);
    ctx.strokeStyle = o.color ?? '#fff';
    ctx.strokeText(str, x, y);
  }
  ctx.fillText(str, x, y);
}

function fit(ctx: CanvasRenderingContext2D, str: string, weight: number, maxSize: number, maxWidth: number): number {
  let size = maxSize;
  ctx.font = `${weight} ${size}px ${FONT}`;
  while (size > 24 && ctx.measureText(str).width > maxWidth) {
    size -= 4;
    ctx.font = `${weight} ${size}px ${FONT}`;
  }
  return size;
}

function wrap(ctx: CanvasRenderingContext2D, str: string, maxWidth: number, maxLines: number): string[] {
  const words = str.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

/**
 * A chunky flat card with a hard offset shadow. `rot` tilts it (degrees) around its centre;
 * `inner` draws the content in the card's own un-rotated coordinates.
 */
function panel(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  fill: string, rot: number, inner?: () => void, shadow: string | null = NAVY, radius = 40
) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.translate(-(x + w / 2), -(y + h / 2));
  if (shadow) {
    rr(ctx, x + 10, y + 12, w, h, radius);
    ctx.fillStyle = shadow;
    ctx.fill();
  }
  rr(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  inner?.();
  ctx.restore();
}

function plus(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.lineWidth = r * 0.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
  ctx.stroke();
}

function chrome(ctx: CanvasRenderingContext2D, slide: Slide, s: RecapStats, t: number) {
  const p = PALS[slide.id];
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  // big soft shapes behind the content
  ctx.fillStyle = p.blob;
  ctx.beginPath();
  ctx.arc(SLIDE_W + 40 - t * 20, 90, 380, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-60 + t * 20, SLIDE_H - 60, 330, 0, Math.PI * 2);
  ctx.fill();

  // confetti shapes living in the margins
  for (let i = 0; i < 16; i++) {
    const left = i % 2 === 0;
    const x = left ? 22 + seeded(i) * 34 : SLIDE_W - 22 - seeded(i + 7) * 34;
    const baseY = 170 + seeded(i + 40) * 1000;
    const y = baseY + Math.sin(t * Math.PI * 2 + i) * 6;
    const r = 8 + seeded(i + 20) * 10;
    const c = p.deco[i % p.deco.length];
    ctx.fillStyle = c;
    ctx.strokeStyle = c;
    const kind = i % 4;
    if (kind === 0) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    else if (kind === 1) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth = 5; ctx.stroke(); }
    else if (kind === 2) plus(ctx, x, y, r);
    else { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.closePath(); ctx.fill(); }
  }

  // header: logo tile + wordmark, year pill on the right
  rr(ctx, 80, 70, 56, 56, 16);
  ctx.fillStyle = p.dark ? WHITE : NAVY;
  ctx.fill();
  ctx.strokeStyle = p.dark ? NAVY : WHITE;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(108, 85);
  ctx.lineTo(108, 111);
  ctx.moveTo(97, 100);
  ctx.lineTo(108, 111);
  ctx.lineTo(119, 100);
  ctx.stroke();
  text(ctx, 'DropGit Recap', 154, 110, { size: 34, weight: 800, color: p.ink });
  const yr = String(s.year);
  ctx.font = `800 32px ${FONT}`;
  const yw = ctx.measureText(yr).width + 44;
  rr(ctx, SLIDE_W - 80 - yw, 70, yw, 56, 28);
  ctx.fillStyle = p.accent;
  ctx.fill();
  text(ctx, yr, SLIDE_W - 80 - yw / 2, 109, { size: 32, weight: 800, color: p.accent === LIME || p.accent === YELLOW ? NAVY : WHITE, align: 'center' });

  // footer
  text(ctx, `@${s.login}`, 80, 1274, { size: 28, weight: 700, color: p.muted });
  text(ctx, SITE_HOST, SLIDE_W - 80, 1274, { size: 28, weight: 700, color: p.muted, align: 'right' });
}

/** Little pill that names the slide. */
function kicker(ctx: CanvasRenderingContext2D, str: string, p: Pal, y = 250) {
  const label = str.toUpperCase();
  ctx.font = `800 28px ${FONT}`;
  const w = ctx.measureText(label).width + 56;
  rr(ctx, 80, y - 46, w, 62, 31);
  ctx.fillStyle = p.dark ? WHITE : NAVY;
  ctx.fill();
  text(ctx, label, 108, y - 4, { size: 28, weight: 800, color: p.dark ? NAVY : WHITE });
}

const num = (n: number) => n.toLocaleString('en-US');
const onColor = (fill: string) => (fill === LIME || fill === YELLOW || fill === MINT || fill === WHITE ? NAVY : WHITE);

// ───────────────────────── slide painters ─────────────────────────

const countUp = (v: number, t: number, delay = 0.05, dur = 0.65) => Math.round(v * stage(t, delay, dur));

function drawIntro(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, avatar: HTMLImageElement | null, t: number) {
  const cx = SLIDE_W / 2;
  const cy = 860;
  const r = 150;

  // headline
  reveal(ctx, t, 0.02, () => {
    text(ctx, 'YOUR YEAR', cx, 330, { size: fit(ctx, 'YOUR YEAR', 800, 168, 920), weight: 800, align: 'center', heavy: true });
  }, 40);
  reveal(ctx, t, 0.12, () => {
    text(ctx, 'IN CODE.', cx, 480, { size: fit(ctx, 'IN CODE.', 800, 168, 920), weight: 800, color: LIME, align: 'center', heavy: true });
  }, 40);
  // concentric rings, rotating slowly
  ctx.save();
  ctx.translate(cx, cy);
  const spin = t * Math.PI * 0.5;
  const ringIn = easeOut(t / 0.6);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, (r + 62) * ringIn, 0, Math.PI * 2); ctx.lineWidth = 26; ctx.strokeStyle = LIME; ctx.stroke();
  ctx.save(); ctx.rotate(spin);
  ctx.setLineDash([2, 34]); ctx.lineWidth = 12; ctx.strokeStyle = PINK;
  ctx.beginPath(); ctx.arc(0, 0, (r + 128) * ringIn, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(0, 0, (r + 190) * ringIn, 0, Math.PI * 2); ctx.lineWidth = 6; ctx.strokeStyle = BLUE; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, (r + 245) * ringIn, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.stroke();
  ctx.restore();

  // avatar
  const pop = Math.max(0.001, easeBack((t - 0.1) / 0.5));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);
  ctx.beginPath();
  ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
  ctx.fillStyle = NAVY;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    ctx.drawImage(avatar, -r, -r, r * 2, r * 2);
  } else {
    ctx.fillStyle = VIOLET;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    text(ctx, (s.login[0] || '?').toUpperCase(), 0, 56, { size: 170, weight: 800, align: 'center' });
  }
  ctx.restore();
  ctx.restore();

  reveal(ctx, t, 0.22, () => {
    const name = s.name;
    const sz = fit(ctx, name, 800, 40, 700);
    ctx.font = `800 ${sz}px ${FONT}`;
    const w = ctx.measureText(name).width + 60;
    rr(ctx, cx - w / 2, 520, w, 70, 35);
    ctx.fillStyle = PINK;
    ctx.fill();
    text(ctx, name, cx, 520 + 47, { size: sz, weight: 800, color: WHITE, align: 'center' });
  }, 20);

  // tilted stat cards
  const slide = (d: number, fn: () => void) => {
    const e = easeBack((t - d) / 0.5);
    if (e <= 0.001) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, e);
    fn();
    ctx.restore();
  };
  slide(0.35, () =>
    panel(ctx, 70, 700, 380, 200, PINK, -8, () => {
      text(ctx, num(countUp(s.total, t, 0.4, 0.5)), 106, 800, { size: fit(ctx, num(s.total), 800, 92, 310), weight: 800, color: WHITE, heavy: true });
      text(ctx, 'contributions', 106, 852, { size: 30, weight: 800, color: 'rgba(255,255,255,0.9)' });
    })
  );
  slide(0.5, () =>
    panel(ctx, 640, 1000, 370, 190, BLUE, 7, () => {
      text(ctx, num(countUp(s.activeDays, t, 0.5, 0.5)), 676, 1096, { size: fit(ctx, num(s.activeDays), 800, 92, 300), weight: 800, color: WHITE, heavy: true });
      text(ctx, 'active days', 676, 1146, { size: 30, weight: 800, color: 'rgba(255,255,255,0.9)' });
    })
  );
  slide(0.65, () =>
    panel(ctx, 700, 640, 290, 150, LIME, 5, () => {
      text(ctx, `${s.longestStreak.length}d`, 736, 726, { size: 76, weight: 800, color: NAVY, heavy: true });
      text(ctx, 'longest streak', 736, 766, { size: 26, weight: 800, color: NAVY });
    })
  );
}

function drawTotal(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, t: number) {
  kicker(ctx, 'Contributions', p);
  const finalLabel = num(s.total);
  const size = fit(ctx, finalLabel, 800, 300, 920);
  text(ctx, num(countUp(s.total, t)), 80, 250 + size * 0.98, { size, weight: 800, color: NAVY, heavy: true });
  const afterNum = 250 + size * 0.95 + 90;
  reveal(ctx, t, 0.2, () =>
    text(
      ctx,
      s.hasPublicData ? `public contributions in ${s.year}` : `We couldn't read a public calendar for ${s.year}`,
      80, afterNum, { size: 38, weight: 700, color: p.muted }
    )
  );

  const tiles: [string, string, string, number][] = [
    [num(countUp(s.activeDays, t)), 'active days', PINK, -2.5],
    [`${countUp(s.activePercent, t)}%`, 'of the year', BLUE, 2],
    [s.avgPerActiveDay ? String(s.avgPerActiveDay) : '0', 'avg / active day', VIOLET, -1.5],
  ];
  const tw = (920 - 2 * 24) / 3;
  tiles.forEach(([v, l, fill, rot], i) => {
    reveal(ctx, t, 0.3 + i * 0.08, () => {
      const x = 80 + i * (tw + 24);
      const y = 680;
      panel(ctx, x, y, tw, 200, fill, rot, () => {
        const vs = fit(ctx, i === 1 ? '100%' : v, 800, 72, tw - 40);
        text(ctx, v, x + 26, y + 100, { size: vs, weight: 800, color: WHITE, heavy: true });
        text(ctx, l, x + 26, y + 150, { size: 26, weight: 700, color: 'rgba(255,255,255,0.9)' });
      }, NAVY, 32);
    });
  });

  if (s.levels.length) {
    reveal(ctx, t, 0.35, () => {
      const px = 80, py = 940, pw = 920, ph = 270;
      panel(ctx, px, py, pw, ph, NAVY, 0, undefined, null, 36);
      const weeks = s.levels.length;
      const gap = 4;
      const inner = pw - 64;
      const cell = Math.floor((inner - gap * (weeks - 1)) / weeks);
      const gridW = weeks * cell + (weeks - 1) * gap;
      const x0 = px + (pw - gridW) / 2;
      const y0 = py + 36;
      const shown = weeks * stage(t, 0.25, 0.6);
      s.levels.forEach((col, w) => {
        if (w > shown) return;
        col.forEach((lvl, r) => {
          if (lvl < 0) return;
          rr(ctx, x0 + w * (cell + gap), y0 + r * (cell + gap), cell, cell, 3);
          ctx.fillStyle = HEAT_LIGHT[lvl];
          ctx.fill();
        });
      });
      text(ctx, `Your ${s.year} contribution calendar`, px + 32, py + ph - 28, { size: 26, weight: 700, color: 'rgba(255,255,255,0.8)' });
    }, 20);
  }
}

function drawMonthly(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, t: number) {
  kicker(ctx, 'Your busiest month', p);
  const m = s.busiestMonth;
  reveal(ctx, t, 0.05, () =>
    text(ctx, MONTH_NAMES[m], 80, 440, { size: fit(ctx, MONTH_NAMES[m], 800, 180, 920), weight: 800, heavy: true })
  );
  reveal(ctx, t, 0.2, () => {
    const label = `${num(countUp(s.monthly[m], t, 0.2, 0.6))} contributions`;
    ctx.font = `800 42px ${FONT}`;
    const w = ctx.measureText(`${num(s.monthly[m])} contributions`).width + 56;
    rr(ctx, 80, 470, w, 74, 37);
    ctx.fillStyle = LIME;
    ctx.fill();
    text(ctx, label, 108, 521, { size: 42, weight: 800, color: NAVY });
  });

  panel(ctx, 60, 590, 960, 610, 'rgba(13,16,51,0.35)', 0, undefined, null, 44);
  const top = 650;
  const bottom = 1110;
  const max = Math.max(...s.monthly, 1);
  const bw = 56;
  const gap = (880 - 12 * bw) / 11;
  const cols = [PINK, YELLOW, MINT, BLUE, LIME, ORANGE];
  s.monthly.forEach((v, i) => {
    const grow = stage(t, 0.15 + i * 0.045, 0.45);
    const h = Math.max(10, ((bottom - top) * v * grow) / max);
    const x = 100 + i * (bw + gap);
    rr(ctx, x, bottom - h, bw, h, 16);
    ctx.fillStyle = i === m ? LIME : cols[i % cols.length];
    ctx.globalAlpha = i === m ? 1 : 0.8;
    ctx.fill();
    ctx.globalAlpha = 1;
    text(ctx, MONTH_NAMES[i][0], x + bw / 2, bottom + 52, { size: 28, weight: 800, color: i === m ? LIME : 'rgba(255,255,255,0.8)', align: 'center' });
    if (i === m && grow > 0.8) text(ctx, num(v), x + bw / 2, bottom - h - 16, { size: 28, weight: 800, color: LIME, align: 'center' });
  });
}

function drawStreak(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, t: number) {
  kicker(ctx, 'Consistency', p);
  reveal(ctx, t, 0.08, () => {
    panel(ctx, 80, 320, 900, 400, NAVY, -2.5, () => {
      text(ctx, 'Longest streak', 130, 400, { size: 34, weight: 800, color: 'rgba(255,255,255,0.8)' });
      const finalStr = String(s.longestStreak.length);
      const sz = fit(ctx, finalStr, 800, 230, 500);
      const cur = String(countUp(s.longestStreak.length, t, 0.1, 0.6));
      text(ctx, cur, 130, 590, { size: sz, weight: 800, color: YELLOW, heavy: true });
      ctx.font = `800 ${sz}px ${FONT}`;
      const unitX = 130 + ctx.measureText(finalStr).width + 24;
      text(ctx, s.longestStreak.length === 1 ? 'day' : 'days', unitX, 590, { size: 64, weight: 800, color: WHITE });
      if (s.longestStreak.start && s.longestStreak.end) {
        text(ctx, `${formatDayLong(s.longestStreak.start)} → ${formatDayLong(s.longestStreak.end)}`, 130, 670, { size: 32, weight: 700, color: 'rgba(255,255,255,0.8)' });
      }
    }, 'rgba(13,16,51,0.45)');
  });
  reveal(ctx, t, 0.28, () => {
    panel(ctx, 100, 770, 900, 390, YELLOW, 2.5, () => {
      text(ctx, 'Busiest day', 150, 850, { size: 34, weight: 800, color: 'rgba(13,16,51,0.75)' });
      if (s.busiestDay) {
        const finalStr = num(s.busiestDay.count);
        const sz = fit(ctx, finalStr, 800, 220, 480);
        text(ctx, num(countUp(s.busiestDay.count, t, 0.3, 0.6)), 150, 1030, { size: sz, weight: 800, color: NAVY, heavy: true });
        ctx.font = `800 ${sz}px ${FONT}`;
        const ux = 150 + ctx.measureText(finalStr).width + 24;
        text(ctx, 'contributions', ux, 1030, { size: 48, weight: 800, color: PINK });
        text(ctx, formatDayLong(s.busiestDay.date), 150, 1110, { size: 36, weight: 700, color: 'rgba(13,16,51,0.8)' });
      }
    }, 'rgba(13,16,51,0.45)');
  });
  if (s.currentStreak > 1) {
    reveal(ctx, t, 0.6, () =>
      text(ctx, `🔥 ${s.currentStreak}-day streak still going`, 80, 1220, { size: 30, weight: 800, color: WHITE })
    , 10);
  }
}

function drawRhythm(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, t: number) {
  kicker(ctx, 'Your weekly rhythm', p);
  const day = WEEKDAY_NAMES[s.busiestWeekday];
  reveal(ctx, t, 0.05, () => {
    text(ctx, `${day}s`, 80, 440, { size: fit(ctx, `${day}s`, 800, 180, 920), weight: 800, heavy: true });
    text(ctx, 'were your most productive day', 80, 505, { size: 40, weight: 700, color: p.muted });
  });

  const max = Math.max(...s.weekday, 1);
  const x0 = 270;
  const maxW = 1000 - x0;
  const cols = [PINK, YELLOW, MINT, VIOLET, ORANGE, LIME, WHITE];
  s.weekday.forEach((v, i) => {
    const y = 590 + i * 84;
    const grow = stage(t, 0.15 + i * 0.06, 0.45);
    const hot = i === s.busiestWeekday;
    text(ctx, WEEKDAY_NAMES[i].slice(0, 3).toUpperCase(), 80, y + 40, { size: 30, weight: 800, color: hot ? LIME : p.muted });
    rr(ctx, x0, y, maxW, 54, 27);
    ctx.fillStyle = 'rgba(13,16,51,0.3)';
    ctx.fill();
    const w = Math.max(54, (maxW * v * grow) / max);
    rr(ctx, x0, y, w, 54, 27);
    ctx.fillStyle = hot ? LIME : cols[i % cols.length];
    ctx.globalAlpha = hot ? 1 : 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
  });
  reveal(ctx, t, 0.7, () => {
    const msg = `${Math.round(s.weekendShare * 100)}% of your contributions landed on weekends`;
    ctx.font = `800 28px ${FONT}`;
    const w = Math.min(920, ctx.measureText(msg).width + 56);
    rr(ctx, 80, 1180, w, 60, 30);
    ctx.fillStyle = LIME;
    ctx.fill();
    text(ctx, msg, 108, 1219, { size: 28, weight: 800, color: NAVY });
  }, 10);
}

function drawLanguages(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, t: number) {
  kicker(ctx, 'Your top languages', p);
  const top = s.languages[0];
  reveal(ctx, t, 0.05, () => {
    text(ctx, top.language, 80, 440, { size: fit(ctx, top.language, 800, 160, 920), weight: 800, color: p.ink, heavy: true });
    text(ctx, `was your #1 language in ${s.year}`, 80, 505, { size: 40, weight: 700, color: p.muted });
  });

  const max = Math.max(s.languages[0].share, 1);
  const cols = [PINK, BLUE, VIOLET, ORANGE, NAVY];
  s.languages.forEach((l, i) => {
    const y = 600 + i * 120;
    const c = cols[i % cols.length];
    reveal(ctx, t, 0.15 + i * 0.07, () => {
      ctx.beginPath();
      ctx.arc(108, y + 36, 30, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      text(ctx, `${i + 1}`, 108, y + 48, { size: 34, weight: 800, color: WHITE, align: 'center' });
      text(ctx, l.language, 160, y + 36, { size: 38, weight: 800 , color: NAVY });
      text(ctx, l.share < 1 ? '<1%' : `${l.share}%`, 1000, y + 36, { size: 28, weight: 700, color: p.muted, align: 'right' });
      rr(ctx, 160, y + 56, 840, 24, 12);
      ctx.fillStyle = 'rgba(13,16,51,0.12)';
      ctx.fill();
      const grow = stage(t, 0.2 + i * 0.07, 0.5);
      rr(ctx, 160, y + 56, Math.max(24, (840 * l.share * grow) / max), 24, 12);
      ctx.fillStyle = c;
      ctx.fill();
    }, 18);
  });
}

function drawRepos(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, t: number) {
  kicker(ctx, 'Top repositories', p);
  reveal(ctx, t, 0.03, () => text(ctx, 'The ones people starred', 80, 350, { size: 62, weight: 800, heavy: true }));
  const fills = [NAVY, PINK, VIOLET];
  const rots = [-2, 1.8, -1.4];
  s.topRepos.slice(0, 3).forEach((r, i) => {
    reveal(ctx, t, 0.12 + i * 0.12, () => {
      const y = 410 + i * 252;
      panel(ctx, 80, y, 910, 224, fills[i], rots[i], () => {
        const ns = fit(ctx, r.name, 800, 46, 560);
        text(ctx, r.name, 120, y + 78, { size: ns, weight: 800, color: WHITE });
        text(ctx, `★ ${num(countUp(r.stars, t, 0.2 + i * 0.1, 0.5))}`, 950, y + 78, { size: 42, weight: 800, color: YELLOW, align: 'right', heavy: true });
        ctx.font = `600 27px ${FONT}`;
        const lines = wrap(ctx, r.description || 'No description yet, but people still starred it.', 800, 2);
        lines.forEach((ln, li) => text(ctx, ln, 120, y + 128 + li * 36, { size: 27, weight: 600, color: 'rgba(255,255,255,0.88)' }));
        const meta = [r.language, `${num(r.forks)} forks`].filter(Boolean).join('  ·  ');
        text(ctx, meta, 120, y + 200, { size: 25, weight: 700, color: LIME });
      }, 'rgba(13,16,51,0.45)', 36);
    }, 40);
  });
  if (s.newRepos > 0) {
    reveal(ctx, t, 0.7, () =>
      text(ctx, `You also started ${s.newRepos} new ${s.newRepos === 1 ? 'repository' : 'repositories'} in ${s.year}`, 80, 1226, { size: 28, weight: 800, color: WHITE })
    , 10);
  }
}

function drawActivity(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, t: number) {
  kicker(ctx, 'Shipping code', p);
  reveal(ctx, t, 0.03, () =>
    text(ctx, 'Commits & pull requests', 80, 350, { size: fit(ctx, 'Commits & pull requests', 800, 66, 920), weight: 800, color: p.ink, heavy: true })
  );
  const rows: [string, number | undefined, string, number][] = [
    ['Commits', s.commits, NAVY, -2],
    ['Pull requests opened', s.prsOpened, PINK, 1.6],
    ['Pull requests merged', s.prsMerged, VIOLET, -1.2],
  ];
  rows.forEach(([label, v, fill, rot], i) => {
    reveal(ctx, t, 0.12 + i * 0.12, () => {
      const y = 420 + i * 260;
      panel(ctx, 80, y, 900, 226, fill, rot, () => {
        text(ctx, label, 126, y + 68, { size: 34, weight: 800, color: 'rgba(255,255,255,0.85)' });
        const finalVal = v === undefined ? '—' : num(v);
        const val = v === undefined ? '—' : num(countUp(v, t, 0.2 + i * 0.1, 0.6));
        text(ctx, val, 126, y + 176, { size: fit(ctx, finalVal, 800, 124, 740), weight: 800, color: i === 0 ? LIME : WHITE, heavy: true });
      }, 'rgba(13,16,51,0.45)', 36);
    }, 40);
  });
  reveal(ctx, t, 0.8, () =>
    text(ctx, 'Counts come from GitHub search and cover public activity.', 80, 1225, { size: 24, weight: 700, color: p.muted })
  , 6);
}

function drawSummary(ctx: CanvasRenderingContext2D, s: RecapStats, p: Pal, t: number) {
  kicker(ctx, `${s.year} in one card`, p);
  reveal(ctx, t, 0.05, () => {
    text(ctx, s.persona.title, 80, 370, { size: fit(ctx, s.persona.title, 800, 88, 920), weight: 800, color: LIME, heavy: true });
    ctx.font = `600 34px ${FONT}`;
    wrap(ctx, s.persona.blurb, 900, 3).forEach((ln, i) => text(ctx, ln, 80, 440 + i * 48, { size: 34, weight: 600, color: p.muted }));
  });

  const tiles: [string, string, string, number][] = [
    [num(s.total), 'contributions', PINK, -3],
    [num(s.activeDays), 'active days', BLUE, 2.5],
    [`${s.longestStreak.length}d`, 'longest streak', LIME, 2],
    [s.languages[0]?.language ?? '—', 'top language', YELLOW, -2.5],
  ];
  const tw = (900 - 30) / 2;
  tiles.forEach(([v, l, fill, rot], i) => {
    const e = easeBack((t - 0.2 - i * 0.09) / 0.4);
    if (e <= 0.001) return;
    const x = 90 + (i % 2) * (tw + 30);
    const y = 650 + Math.floor(i / 2) * 266;
    ctx.save();
    ctx.translate(x + tw / 2, y + 113);
    ctx.scale(e, e);
    ctx.translate(-(x + tw / 2), -(y + 113));
    const ink = onColor(fill);
    panel(ctx, x, y, tw, 226, fill, rot, () => {
      text(ctx, v, x + 34, y + 122, { size: fit(ctx, v, 800, 86, tw - 68), weight: 800, color: ink, heavy: true });
      text(ctx, l, x + 34, y + 176, { size: 28, weight: 800, color: ink === NAVY ? 'rgba(13,16,51,0.75)' : 'rgba(255,255,255,0.9)' });
    }, 'rgba(0,0,0,0.45)', 36);
    ctx.restore();
  });
  reveal(ctx, t, 0.7, () =>
    text(ctx, `Get your own recap at ${SITE_HOST}`, SLIDE_W / 2, 1228, { size: 30, weight: 800, color: LIME, align: 'center' })
  , 8);
}

export interface Milestone { emoji: string; text: string; big: boolean }

/** A celebratory call-out for a slide, when the numbers earn one. */
export function milestoneFor(slide: Slide, s: RecapStats): Milestone | null {
  switch (slide.id) {
    case 'total':
      if (s.total >= 10000) return { emoji: '🏆', text: '10,000+ contributions. Legendary!', big: true };
      if (s.total >= 5000) return { emoji: '🚀', text: '5,000+ contributions. Unstoppable!', big: true };
      if (s.total >= 1000) return { emoji: '🎉', text: 'Hurray! 1,000+ contributions!', big: true };
      if (s.total >= 100) return { emoji: '👏', text: '100+ contributions. Great year!', big: false };
      return null;
    case 'streak':
      if (s.longestStreak.length >= 100) return { emoji: '🔥', text: '100-day streak. Incredible!', big: true };
      if (s.longestStreak.length >= 30) return { emoji: '🔥', text: '30+ day streak. On fire!', big: true };
      if (s.longestStreak.length >= 7) return { emoji: '⚡', text: 'A full week-long streak!', big: false };
      return null;
    case 'repos': {
      const stars = s.topRepos[0]?.stars ?? 0;
      if (stars >= 1000) return { emoji: '⭐', text: '1,000+ stars on one repo!', big: true };
      if (stars >= 100) return { emoji: '⭐', text: '100+ stars on one repo!', big: false };
      return null;
    }
    case 'activity':
      if ((s.prsMerged ?? 0) >= 50) return { emoji: '🦈', text: '50+ merged pull requests!', big: true };
      if ((s.prsMerged ?? 0) >= 10) return { emoji: '✅', text: '10+ merged pull requests', big: false };
      return null;
    case 'summary':
      return { emoji: '🎊', text: `That's your ${s.year}. Share it!`, big: false };
    default:
      return null;
  }
}

export function drawSlide(
  ctx: CanvasRenderingContext2D,
  slide: Slide,
  stats: RecapStats,
  avatar: HTMLImageElement | null,
  t = 1,
  time = 6 // seconds since the slide appeared; the default is the frame used for saved images
) {
  ctx.save();
  ctx.clearRect(0, 0, SLIDE_W, SLIDE_H);
  if (slide.occasion) {
    drawGreeting(ctx, slide.occasion, stats, SITE_HOST, t, time);
    ctx.restore();
    return;
  }
  chrome(ctx, slide, stats, t);
  const a = PALS[slide.id];
  switch (slide.id) {
    case 'intro': drawIntro(ctx, stats, a, avatar, t); break;
    case 'total': drawTotal(ctx, stats, a, t); break;
    case 'monthly': drawMonthly(ctx, stats, a, t); break;
    case 'streak': drawStreak(ctx, stats, a, t); break;
    case 'rhythm': drawRhythm(ctx, stats, a, t); break;
    case 'languages': drawLanguages(ctx, stats, a, t); break;
    case 'repos': drawRepos(ctx, stats, a, t); break;
    case 'activity': drawActivity(ctx, stats, a, t); break;
    case 'summary': drawSummary(ctx, stats, a, t); break;
  }
  ctx.restore();
}

/** Loads an avatar with CORS so the canvas stays exportable; resolves null on failure. */
export function loadAvatar(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url.includes('?') ? `${url}&s=400` : `${url}?s=400`;
  });
}

export function slideToBlob(
  slide: Slide, stats: RecapStats, avatar: HTMLImageElement | null
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = SLIDE_W;
  canvas.height = SLIDE_H;
  const ctx = canvas.getContext('2d')!;
  drawSlide(ctx, slide, stats, avatar);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not render slide'))), 'image/png')
  );
}
