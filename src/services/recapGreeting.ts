import type { RecapStats } from '../types/index.ts';

// The closing greeting slide. It only appears around an occasion, chosen from the viewer's date.
// `t` (0 → 1) drives the entrance; `time` (seconds) keeps the particles and lights moving after it.

export const COMPANY = 'Drenchack Tech Company';

type OccasionId = 'christmas' | 'newyear' | 'valentine' | 'easter';

export interface Occasion {
  id: OccasionId;
  title: string; // alt text / thumbnail label
  kicker: string;
  lead: string;
  headline: string;
  message: string;
}

/** Western Easter Sunday (anonymous Gregorian algorithm). */
export function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

export function occasionFor(now: Date = new Date()): Occasion | null {
  const month = now.getMonth() + 1;
  const day = now.getDate();

  if ((month === 12 && day === 31) || (month === 1 && day <= 7)) {
    const year = month === 12 ? now.getFullYear() + 1 : now.getFullYear();
    return {
      id: 'newyear', title: 'New Year greeting', kicker: 'A NEW CHAPTER', lead: 'Happy New Year', headline: String(year),
      message: 'Thank you for building with us. Here is to your best work yet.',
    };
  }
  if (month === 12) {
    return {
      id: 'christmas', title: 'Christmas greeting', kicker: 'SEASON\u2019S GREETINGS', lead: 'Merry', headline: 'Christmas',
      message: 'Thank you for building with us this year. Wishing you joy, rest and a bright New Year.',
    };
  }
  if (month === 2 && day >= 10 && day <= 14) {
    return {
      id: 'valentine', title: 'Valentine greeting', kicker: 'WITH APPRECIATION', lead: 'Happy', headline: 'Valentine\u2019s',
      message: 'Here is to the work you love and the people you build it for.',
    };
  }
  const sunday = easter(now.getFullYear()).getTime();
  const today = new Date(now.getFullYear(), month - 1, day).getTime();
  const fromEaster = Math.round((today - sunday) / 86_400_000);
  if (fromEaster >= -2 && fromEaster <= 1) {
    return {
      id: 'easter', title: 'Easter greeting', kicker: 'SEASON\u2019S GREETINGS', lead: 'Happy', headline: 'Easter',
      message: 'Wishing you renewal and rest, and a season of fresh ideas.',
    };
  }
  return null;
}

export const PALETTE = { pink: '#f7b3cc', hotPink: '#e8588f', violet: '#5b3a9e', brown: '#4a271a', cream: '#fff6ef' };
const { pink: PINK, hotPink: HOT, violet: VIOLET, brown: BROWN, cream: CREAM } = PALETTE;

const FONT = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const W = 1080;
const H = 1350;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number, from: number, dur: number) => 1 - Math.pow(1 - clamp01((t - from) / dur), 3);
/** Ease with a small overshoot, so shapes feel placed by hand. */
const settle = (t: number, from: number, dur: number) => {
  const x = clamp01((t - from) / dur) - 1;
  return 1 + 2.4 * x * x * x + 1.4 * x * x;
};
const seeded = (i: number) => {
  const x = Math.sin(i * 91.7 + 47.3) * 43758.5453;
  return x - Math.floor(x);
};

function write(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, weight: number, color: string, maxWidth = 920) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y, maxWidth);
}

function rise(ctx: CanvasRenderingContext2D, t: number, from: number, draw: () => void) {
  const e = ease(t, from, 0.28);
  if (e <= 0) return;
  ctx.save();
  ctx.globalAlpha = e;
  ctx.translate(0, (1 - e) * 44);
  draw();
  ctx.restore();
}

/** Scales `draw` in around (x, y). */
function pop(ctx: CanvasRenderingContext2D, t: number, from: number, x: number, y: number, draw: () => void) {
  if (t <= from) return;
  const k = settle(t, from, 0.3);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  draw();
  ctx.restore();
}

function polygon(ctx: CanvasRenderingContext2D, color: string, pts: [number, number][]) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 22; // a thick round join softens the corners
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function dot(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function heart(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, s: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s);
  ctx.bezierCurveTo(x - s * 1.8, y - s * 0.15, x - s * 0.8, y - s * 1.45, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.8, y - s * 1.45, x + s * 1.8, y - s * 0.15, x, y + s);
  ctx.fill();
}

/** A flat illustration standing on the violet band, in the right-hand column. */
function artwork(ctx: CanvasRenderingContext2D, o: Occasion, t: number, time: number) {
  const x = 780;
  const ground = 1040;
  const sway = Math.sin(time * 1.4) * 0.012;

  if (o.id === 'christmas') {
    pop(ctx, t, 0.2, x, ground, () => {
      ctx.fillStyle = BROWN;
      ctx.fillRect(-34, -80, 68, 80);
      ctx.rotate(sway);
      polygon(ctx, VIOLET, [[-200, -70], [200, -70], [0, -270]]);
      polygon(ctx, VIOLET, [[-165, -190], [165, -190], [0, -380]]);
      polygon(ctx, VIOLET, [[-125, -305], [125, -305], [0, -470]]);
    });
    const baubles: [number, number, string][] = [
      [-10, -400, PINK], [48, -315, CREAM], [-62, -268, HOT], [22, -212, PINK], [-118, -126, CREAM], [104, -118, HOT], [-4, -130, PINK],
    ];
    baubles.forEach(([dx, dy, color], i) =>
      pop(ctx, t, 0.45 + i * 0.04, x + dx, ground + dy, () => dot(ctx, color, 0, 0, 17))
    );
    pop(ctx, t, 0.65, x, ground - 492, () => {
      ctx.rotate(Math.sin(time * 1.1) * 0.12);
      const star: [number, number][] = Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 18 : 42;
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      polygon(ctx, HOT, star);
    });
    // a wrapped gift beside the tree
    pop(ctx, t, 0.55, 545, ground, () => {
      ctx.fillStyle = HOT;
      ctx.fillRect(-62, -104, 124, 104);
      ctx.fillStyle = BROWN;
      ctx.fillRect(-72, -128, 144, 30);
      ctx.fillStyle = CREAM;
      ctx.fillRect(-12, -128, 24, 128);
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.ellipse(side * 26, -146, 28, 15, side * 0.45, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  } else if (o.id === 'newyear') {
    pop(ctx, t, 0.2, x, 790, () => {
      ctx.rotate(time * 0.12);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        polygon(ctx, i % 2 ? VIOLET : HOT, [[-14, -90], [14, -90], [34, -220], [-34, -220]]);
      }
      dot(ctx, BROWN, 0, 0, 68);
    });
  } else if (o.id === 'valentine') {
    const beat = 1 + Math.max(0, Math.sin(time * 4)) * 0.025;
    pop(ctx, t, 0.2, x - 40, 800, () => heart(ctx, VIOLET, 0, 0, 160 * beat));
    pop(ctx, t, 0.4, x + 110, 900, () => heart(ctx, HOT, 0, 0, 90 * beat));
    pop(ctx, t, 0.55, x - 190, 965, () => heart(ctx, BROWN, 0, 0, 55));
  } else {
    ([[-90, 150, VIOLET, HOT], [105, 120, HOT, CREAM], [-250, 90, BROWN, PINK]] as const).forEach(([dx, size, color, band], i) =>
      pop(ctx, t, 0.2 + i * 0.12, x + dx, ground, () => {
        ctx.rotate(sway * 4 * (i % 2 ? -1 : 1));
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, -size, size * 0.74, size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = band;
        ctx.fillRect(-size * 0.72, -size * 1.08, size * 1.44, size * 0.16);
      })
    );
  }
}

/** Splits text into lines no wider than `width`. */
function lines(ctx: CanvasRenderingContext2D, str: string, width: number): string[] {
  const out = [''];
  for (const word of str.split(' ')) {
    const next = `${out[out.length - 1]} ${word}`.trim();
    if (ctx.measureText(next).width <= width || !out[out.length - 1]) out[out.length - 1] = next;
    else out.push(word);
  }
  return out;
}

export function drawGreeting(
  ctx: CanvasRenderingContext2D, o: Occasion, s: RecapStats, host: string, t: number, time: number
) {
  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, W, H);

  // a few slow flakes behind everything
  for (let i = 0; i < 34; i++) {
    const y = ((seeded(i) * H + time * (18 + seeded(i + 5) * 22)) % H);
    const x = seeded(i + 2) * W + Math.sin(time * 0.6 + i) * 10;
    dot(ctx, CREAM, x, y, 4 + seeded(i + 9) * 5);
  }

  rise(ctx, t, 0, () => {
    write(ctx, o.kicker.charAt(0) + o.kicker.slice(1).toLowerCase(), 80, 120, 34, 700, VIOLET, 700);
    ctx.fillStyle = BROWN;
    ctx.fillRect(80, 150, 920, 4);
  });
  const [first, second] = o.id === 'newyear' ? ['Happy New', `Year, ${o.headline}.`] : [o.lead, `${o.headline}.`];
  rise(ctx, t, 0.08, () => write(ctx, first, 72, 350, 176, 800, BROWN, 930));
  rise(ctx, t, 0.18, () => write(ctx, second, 72, 530, 184, 800, VIOLET, 930));

  rise(ctx, t, 0.4, () => {
    ctx.font = `600 36px ${FONT}`;
    lines(ctx, o.message, 370).forEach((line, i) => write(ctx, line, 80, 660 + i * 52, 36, 600, BROWN, 390));
  });

  // signature band
  const up = ease(t, 0.05, 0.3);
  ctx.save();
  ctx.translate(0, (1 - up) * 320);
  ctx.fillStyle = BROWN;
  ctx.fillRect(0, 1040, W, H - 1040);
  rise(ctx, t, 0.6, () => write(ctx, 'With warm wishes from', 80, 1125, 30, 600, PINK));
  rise(ctx, t, 0.68, () => write(ctx, COMPANY, 80, 1197, 64, 800, CREAM, 920));
  write(ctx, `@${s.login}`, 80, 1286, 26, 600, PINK, 400);
  ctx.textAlign = 'right';
  ctx.fillText(host, W - 80, 1286);
  ctx.restore();

  // scaled about its base so it stays clear of the headline
  ctx.save();
  ctx.translate(780, 1040);
  ctx.scale(0.86, 0.86);
  ctx.translate(-780, -1040);
  artwork(ctx, o, t, time);
  ctx.restore();
}
