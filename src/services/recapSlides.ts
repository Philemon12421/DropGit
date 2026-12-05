import type { RecapStats } from '../types/index.ts';
import { MONTH_NAMES, WEEKDAY_NAMES, formatDayLong } from './recapStats.ts';

// Slides are drawn straight onto a <canvas>. The same function paints the on-screen preview and the
// exported PNG, so what people see is exactly what they download and share.

export const SLIDE_W = 1080;
export const SLIDE_H = 1350;
export const SITE_HOST = 'dropgit.vercel.app';

const FONT = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MUTED = 'rgba(255,255,255,0.62)';
const FAINT = 'rgba(255,255,255,0.10)';
const HEAT = ['rgba(255,255,255,0.07)', '#0e4429', '#006d32', '#26a641', '#39d353'];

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

export type SlideKind =
  | 'intro' | 'total' | 'monthly' | 'streak' | 'rhythm'
  | 'languages' | 'repos' | 'activity' | 'summary';

export interface Slide {
  id: SlideKind;
  title: string; // short label used for alt text / thumbnails
  accent: string;
  bg: [string, string];
}

const THEMES: Record<SlideKind, { accent: string; bg: [string, string] }> = {
  intro: { accent: '#34d399', bg: ['#07110d', '#0b1f19'] },
  total: { accent: '#39d353', bg: ['#08100a', '#0e2415'] },
  monthly: { accent: '#a78bfa', bg: ['#0c0a16', '#1a1433'] },
  streak: { accent: '#fbbf24', bg: ['#130f06', '#2a1e08'] },
  rhythm: { accent: '#38bdf8', bg: ['#07101a', '#0b2236'] },
  languages: { accent: '#fb7185', bg: ['#150a0d', '#2f1219'] },
  repos: { accent: '#fb923c', bg: ['#140c06', '#2d1a0a'] },
  activity: { accent: '#2dd4bf', bg: ['#071312', '#0a2a28'] },
  summary: { accent: '#34d399', bg: ['#07110d', '#102a20'] },
};

export function buildSlides(s: RecapStats): Slide[] {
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
  return kinds.map(([id, title]) => ({ id, title, ...THEMES[id] }));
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

interface TextOpts { size: number; weight?: number; color?: string; align?: CanvasTextAlign }

function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, o: TextOpts) {
  ctx.font = `${o.weight ?? 700} ${o.size}px ${FONT}`;
  ctx.fillStyle = o.color ?? '#fff';
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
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

function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent?: string) {
  rr(ctx, x, y, w, h, 36);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent ? `${accent}55` : FAINT;
  ctx.stroke();
}

function chrome(ctx: CanvasRenderingContext2D, slide: Slide, s: RecapStats, t: number) {
  const g = ctx.createLinearGradient(0, 0, SLIDE_W * 0.4, SLIDE_H);
  g.addColorStop(0, slide.bg[0]);
  g.addColorStop(1, slide.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  const glow = ctx.createRadialGradient(SLIDE_W * 0.85, SLIDE_H * 0.08, 0, SLIDE_W * 0.85, SLIDE_H * 0.08, 700);
  glow.addColorStop(0, `${slide.accent}38`);
  glow.addColorStop(1, `${slide.accent}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  // soft drifting dots
  for (let i = 0; i < 26; i++) {
    const x = seeded(i) * SLIDE_W;
    const baseY = seeded(i + 50) * SLIDE_H;
    const y = baseY - t * (30 + seeded(i + 90) * 60);
    const r = 2 + seeded(i + 20) * 5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `${slide.accent}${i % 3 === 0 ? '55' : '22'}`;
    ctx.fill();
  }

  // header: logo tile + wordmark, year on the right
  rr(ctx, 80, 70, 56, 56, 16);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = '#0b0d12';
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
  text(ctx, 'DropGit Recap', 154, 110, { size: 34, weight: 800 });
  text(ctx, String(s.year), SLIDE_W - 80, 110, { size: 34, weight: 800, color: slide.accent, align: 'right' });

  // footer
  text(ctx, `@${s.login}`, 80, 1274, { size: 28, weight: 600, color: MUTED });
  text(ctx, SITE_HOST, SLIDE_W - 80, 1274, { size: 28, weight: 600, color: MUTED, align: 'right' });
}

function kicker(ctx: CanvasRenderingContext2D, str: string, accent: string, y = 250) {
  text(ctx, str.toUpperCase(), 80, y, { size: 30, weight: 800, color: accent });
}

const num = (n: number) => n.toLocaleString('en-US');

// ───────────────────────── slide painters ─────────────────────────

const countUp = (v: number, t: number, delay = 0.05, dur = 0.65) => Math.round(v * stage(t, delay, dur));

function drawIntro(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, avatar: HTMLImageElement | null, t: number) {
  const cx = SLIDE_W / 2;
  const cy = 520;
  const r = 170;
  const pop = Math.max(0.001, easeBack(t / 0.5));

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);
  ctx.translate(-cx, -cy);
  // pulsing ring
  const pulse = 14 + Math.sin(t * Math.PI * 2) * 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r + pulse, 0, Math.PI * 2);
  ctx.fillStyle = `${a}30`;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    ctx.drawImage(avatar, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    text(ctx, (s.login[0] || '?').toUpperCase(), cx, cy + 56, { size: 170, weight: 800, align: 'center' });
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = a;
  ctx.stroke();
  ctx.restore();

  reveal(ctx, t, 0.25, () => {
    const nameSize = fit(ctx, s.name, 800, 68, 900);
    text(ctx, s.name, cx, 790, { size: nameSize, weight: 800, align: 'center' });
    text(ctx, `@${s.login}`, cx, 846, { size: 38, weight: 600, color: MUTED, align: 'center' });
  });
  reveal(ctx, t, 0.4, () => text(ctx, `Your ${s.year}`, cx, 1010, { size: 120, weight: 800, align: 'center' }));
  reveal(ctx, t, 0.5, () => text(ctx, 'on GitHub', cx, 1130, { size: 120, weight: 800, color: a, align: 'center' }));
  reveal(ctx, t, 0.65, () => text(ctx, 'Swipe to see your year  →', cx, 1205, { size: 30, weight: 600, color: MUTED, align: 'center' }), 10);
}

function drawTotal(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, t: number) {
  kicker(ctx, 'Contributions', a);
  const finalLabel = num(s.total);
  const size = fit(ctx, finalLabel, 800, 300, 920);
  text(ctx, num(countUp(s.total, t)), 80, 250 + size * 0.95, { size, weight: 800 });
  const afterNum = 250 + size * 0.95 + 100;
  reveal(ctx, t, 0.2, () =>
    text(
      ctx,
      s.hasPublicData ? `public contributions in ${s.year}` : `We couldn't read a public calendar for ${s.year}`,
      80, afterNum, { size: 38, weight: 600, color: MUTED }
    )
  );

  const tiles: [string, string][] = [
    [num(countUp(s.activeDays, t)), 'active days'],
    [`${countUp(s.activePercent, t)}%`, 'of the year'],
    [s.avgPerActiveDay ? String(s.avgPerActiveDay) : '0', 'avg / active day'],
  ];
  const tw = (920 - 2 * 24) / 3;
  tiles.forEach(([v, l], i) => {
    reveal(ctx, t, 0.3 + i * 0.08, () => {
      const x = 80 + i * (tw + 24);
      const y = 680;
      card(ctx, x, y, tw, 200);
      const vs = fit(ctx, i === 1 ? '100%' : v, 800, 72, tw - 40);
      text(ctx, v, x + 28, y + 100, { size: vs, weight: 800, color: i === 1 ? a : '#fff' });
      text(ctx, l, x + 28, y + 150, { size: 26, weight: 600, color: MUTED });
    });
  });

  if (s.levels.length) {
    const weeks = s.levels.length;
    const gap = 4;
    const cell = Math.floor((920 - gap * (weeks - 1)) / weeks);
    const gridW = weeks * cell + (weeks - 1) * gap;
    const x0 = 80 + (920 - gridW) / 2;
    const y0 = 970;
    const shown = weeks * stage(t, 0.25, 0.6);
    s.levels.forEach((col, w) => {
      if (w > shown) return;
      col.forEach((lvl, r) => {
        if (lvl < 0) return;
        rr(ctx, x0 + w * (cell + gap), y0 + r * (cell + gap), cell, cell, 3);
        ctx.fillStyle = HEAT[lvl];
        ctx.fill();
      });
    });
    reveal(ctx, t, 0.6, () =>
      text(ctx, `Your ${s.year} contribution calendar`, 80, y0 + 7 * (cell + gap) + 54, { size: 26, weight: 600, color: MUTED })
    , 8);
  }
}

function drawMonthly(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, t: number) {
  kicker(ctx, 'Your busiest month', a);
  const m = s.busiestMonth;
  reveal(ctx, t, 0.05, () =>
    text(ctx, MONTH_NAMES[m], 80, 420, { size: fit(ctx, MONTH_NAMES[m], 800, 170, 920), weight: 800 })
  );
  reveal(ctx, t, 0.2, () =>
    text(ctx, `${num(countUp(s.monthly[m], t, 0.2, 0.6))} contributions`, 80, 500, { size: 44, weight: 700, color: a })
  );

  const top = 600;
  const bottom = 1140;
  const max = Math.max(...s.monthly, 1);
  const bw = 58;
  const gap = (920 - 12 * bw) / 11;
  s.monthly.forEach((v, i) => {
    const grow = stage(t, 0.15 + i * 0.045, 0.45);
    const h = Math.max(8, ((bottom - top) * v * grow) / max);
    const x = 80 + i * (bw + gap);
    rr(ctx, x, bottom - h, bw, h, 14);
    ctx.fillStyle = i === m ? a : 'rgba(255,255,255,0.16)';
    ctx.fill();
    text(ctx, MONTH_NAMES[i][0], x + bw / 2, bottom + 52, { size: 28, weight: 700, color: i === m ? '#fff' : MUTED, align: 'center' });
    if (i === m && grow > 0.8) text(ctx, num(v), x + bw / 2, bottom - h - 18, { size: 28, weight: 800, align: 'center' });
  });
}

function drawStreak(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, t: number) {
  kicker(ctx, 'Consistency', a);
  reveal(ctx, t, 0.08, () => {
    card(ctx, 80, 320, 920, 400, a);
    text(ctx, 'Longest streak', 130, 400, { size: 34, weight: 700, color: MUTED });
    const finalStr = String(s.longestStreak.length);
    const sz = fit(ctx, finalStr, 800, 220, 500);
    const cur = String(countUp(s.longestStreak.length, t, 0.1, 0.6));
    text(ctx, cur, 130, 590, { size: sz, weight: 800, color: a });
    ctx.font = `800 ${sz}px ${FONT}`;
    const unitX = 130 + ctx.measureText(finalStr).width + 24;
    text(ctx, s.longestStreak.length === 1 ? 'day' : 'days', unitX, 590, { size: 64, weight: 800 });
    if (s.longestStreak.start && s.longestStreak.end) {
      text(ctx, `${formatDayLong(s.longestStreak.start)} → ${formatDayLong(s.longestStreak.end)}`, 130, 670, { size: 34, weight: 600, color: MUTED });
    }
  });
  reveal(ctx, t, 0.28, () => {
    card(ctx, 80, 760, 920, 400);
    text(ctx, 'Busiest day', 130, 840, { size: 34, weight: 700, color: MUTED });
    if (s.busiestDay) {
      const finalStr = num(s.busiestDay.count);
      const sz = fit(ctx, finalStr, 800, 220, 500);
      text(ctx, num(countUp(s.busiestDay.count, t, 0.3, 0.6)), 130, 1030, { size: sz, weight: 800 });
      ctx.font = `800 ${sz}px ${FONT}`;
      const ux = 130 + ctx.measureText(finalStr).width + 24;
      text(ctx, 'contributions', ux, 1030, { size: 52, weight: 800, color: a });
      text(ctx, formatDayLong(s.busiestDay.date), 130, 1110, { size: 38, weight: 600, color: MUTED });
    }
  });
  if (s.currentStreak > 1) {
    reveal(ctx, t, 0.6, () =>
      text(ctx, `🔥 ${s.currentStreak}-day streak still going`, 80, 1215, { size: 30, weight: 700, color: a })
    , 10);
  }
}

function drawRhythm(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, t: number) {
  kicker(ctx, 'Your weekly rhythm', a);
  const day = WEEKDAY_NAMES[s.busiestWeekday];
  reveal(ctx, t, 0.05, () => {
    text(ctx, `${day}s`, 80, 420, { size: fit(ctx, `${day}s`, 800, 170, 920), weight: 800 });
    text(ctx, 'were your most productive day', 80, 490, { size: 40, weight: 600, color: MUTED });
  });

  const max = Math.max(...s.weekday, 1);
  const x0 = 270;
  const maxW = 1000 - x0;
  s.weekday.forEach((v, i) => {
    const y = 580 + i * 84;
    const grow = stage(t, 0.15 + i * 0.06, 0.45);
    text(ctx, WEEKDAY_NAMES[i].slice(0, 3), 80, y + 40, { size: 32, weight: 700, color: i === s.busiestWeekday ? '#fff' : MUTED });
    rr(ctx, x0, y, maxW, 54, 27);
    ctx.fillStyle = FAINT;
    ctx.fill();
    const w = Math.max(54, (maxW * v * grow) / max);
    rr(ctx, x0, y, w, 54, 27);
    ctx.fillStyle = i === s.busiestWeekday ? a : 'rgba(255,255,255,0.32)';
    ctx.fill();
  });
  reveal(ctx, t, 0.7, () =>
    text(ctx, `${Math.round(s.weekendShare * 100)}% of your contributions landed on weekends`, 80, 1215, { size: 30, weight: 700, color: a })
  , 10);
}

function drawLanguages(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, t: number) {
  kicker(ctx, 'Your top languages', a);
  const top = s.languages[0];
  reveal(ctx, t, 0.05, () => {
    text(ctx, top.language, 80, 420, { size: fit(ctx, top.language, 800, 150, 920), weight: 800 });
    text(ctx, `was your #1 language in ${s.year}`, 80, 490, { size: 40, weight: 600, color: MUTED });
  });

  const max = s.languages[0].count;
  s.languages.forEach((l, i) => {
    const y = 600 + i * 120;
    reveal(ctx, t, 0.15 + i * 0.07, () => {
      text(ctx, `${i + 1}`, 80, y + 46, { size: 40, weight: 800, color: a });
      text(ctx, l.language, 140, y + 36, { size: 38, weight: 700 });
      text(ctx, `${l.count} ${l.count === 1 ? 'repo' : 'repos'}`, 1000, y + 36, { size: 28, weight: 600, color: MUTED, align: 'right' });
      rr(ctx, 140, y + 56, 860, 22, 11);
      ctx.fillStyle = FAINT;
      ctx.fill();
      const grow = stage(t, 0.2 + i * 0.07, 0.5);
      rr(ctx, 140, y + 56, Math.max(22, (860 * l.count * grow) / max), 22, 11);
      ctx.fillStyle = i === 0 ? a : 'rgba(255,255,255,0.4)';
      ctx.fill();
    }, 18);
  });
}

function drawRepos(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, t: number) {
  kicker(ctx, 'Top repositories', a);
  reveal(ctx, t, 0.03, () => text(ctx, 'The ones people starred', 80, 340, { size: 60, weight: 800 }));
  s.topRepos.slice(0, 3).forEach((r, i) => {
    reveal(ctx, t, 0.12 + i * 0.12, () => {
      const y = 410 + i * 252;
      card(ctx, 80, y, 920, 228, i === 0 ? a : undefined);
      const ns = fit(ctx, r.name, 800, 46, 600);
      text(ctx, r.name, 120, y + 80, { size: ns, weight: 800 });
      text(ctx, `★ ${num(countUp(r.stars, t, 0.2 + i * 0.1, 0.5))}`, 960, y + 80, { size: 40, weight: 800, color: a, align: 'right' });
      ctx.font = `500 28px ${FONT}`;
      const lines = wrap(ctx, r.description || 'No description yet, but people still starred it.', 800, 2);
      lines.forEach((ln, li) => text(ctx, ln, 120, y + 130 + li * 38, { size: 28, weight: 500, color: MUTED }));
      const meta = [r.language, `${num(r.forks)} forks`].filter(Boolean).join('  ·  ');
      text(ctx, meta, 120, y + 204, { size: 26, weight: 600, color: 'rgba(255,255,255,0.45)' });
    }, 40);
  });
  if (s.newRepos > 0) {
    reveal(ctx, t, 0.7, () =>
      text(ctx, `You also started ${s.newRepos} new ${s.newRepos === 1 ? 'repository' : 'repositories'} in ${s.year}`, 80, 1218, { size: 28, weight: 700, color: a })
    , 10);
  }
}

function drawActivity(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, t: number) {
  kicker(ctx, 'Shipping code', a);
  reveal(ctx, t, 0.03, () =>
    text(ctx, 'Commits & pull requests', 80, 340, { size: fit(ctx, 'Commits & pull requests', 800, 66, 920), weight: 800 })
  );
  const rows: [string, number | undefined][] = [
    ['Commits', s.commits],
    ['Pull requests opened', s.prsOpened],
    ['Pull requests merged', s.prsMerged],
  ];
  rows.forEach(([label, v], i) => {
    reveal(ctx, t, 0.12 + i * 0.12, () => {
      const y = 420 + i * 260;
      card(ctx, 80, y, 920, 230, i === 0 ? a : undefined);
      text(ctx, label, 130, y + 70, { size: 34, weight: 700, color: MUTED });
      const finalVal = v === undefined ? '—' : num(v);
      const val = v === undefined ? '—' : num(countUp(v, t, 0.2 + i * 0.1, 0.6));
      text(ctx, val, 130, y + 175, { size: fit(ctx, finalVal, 800, 120, 760), weight: 800, color: i === 0 ? a : '#fff' });
    }, 40);
  });
  reveal(ctx, t, 0.8, () =>
    text(ctx, 'Counts come from GitHub search and cover public activity.', 80, 1225, { size: 24, weight: 500, color: 'rgba(255,255,255,0.45)' })
  , 6);
}

function drawSummary(ctx: CanvasRenderingContext2D, s: RecapStats, a: string, t: number) {
  kicker(ctx, `${s.year} in one card`, a);
  reveal(ctx, t, 0.05, () => {
    text(ctx, s.persona.title, 80, 360, { size: fit(ctx, s.persona.title, 800, 84, 920), weight: 800 });
    ctx.font = `500 34px ${FONT}`;
    wrap(ctx, s.persona.blurb, 900, 3).forEach((ln, i) => text(ctx, ln, 80, 430 + i * 48, { size: 34, weight: 500, color: MUTED }));
  });

  const tiles: [string, string][] = [
    [num(s.total), 'contributions'],
    [num(s.activeDays), 'active days'],
    [`${s.longestStreak.length}d`, 'longest streak'],
    [s.languages[0]?.language ?? '—', 'top language'],
  ];
  const tw = (920 - 24) / 2;
  tiles.forEach(([v, l], i) => {
    const e = easeBack((t - 0.2 - i * 0.09) / 0.4);
    if (e <= 0.001) return;
    const x = 80 + (i % 2) * (tw + 24);
    const y = 640 + Math.floor(i / 2) * 250;
    ctx.save();
    ctx.translate(x + tw / 2, y + 113);
    ctx.scale(e, e);
    ctx.translate(-(x + tw / 2), -(y + 113));
    card(ctx, x, y, tw, 226, i === 0 ? a : undefined);
    text(ctx, v, x + 36, y + 120, { size: fit(ctx, v, 800, 84, tw - 72), weight: 800, color: i === 0 ? a : '#fff' });
    text(ctx, l, x + 36, y + 176, { size: 28, weight: 600, color: MUTED });
    ctx.restore();
  });
  reveal(ctx, t, 0.7, () =>
    text(ctx, `Get your own recap at ${SITE_HOST}`, SLIDE_W / 2, 1228, { size: 30, weight: 800, color: a, align: 'center' })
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
  t = 1
) {
  ctx.save();
  ctx.clearRect(0, 0, SLIDE_W, SLIDE_H);
  chrome(ctx, slide, stats, t);
  const a = slide.accent;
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
