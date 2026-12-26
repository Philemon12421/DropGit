import type { RecapRawData, RecapStats } from '../types/index.ts';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const DAY_MS = 86_400_000;

function parseDay(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Monday-first weekday index (0 = Mon … 6 = Sun) for a YYYY-MM-DD string. */
function weekdayIndex(date: string): number {
  return (new Date(parseDay(date)).getUTCDay() + 6) % 7;
}

function levelFor(count: number, max: number): number {
  if (count <= 0) return 0;
  if (max <= 0) return 0;
  const r = count / max;
  if (r > 0.75) return 4;
  if (r > 0.5) return 3;
  if (r > 0.25) return 2;
  return 1;
}

export function formatDayLong(date: string): string {
  const d = new Date(parseDay(date));
  return `${MONTH_NAMES[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}`;
}

// Markup and styling would otherwise outrank the programming language of most web projects.
const MARKUP = new Set(['HTML', 'CSS', 'SCSS', 'Sass', 'Less']);

/** Every repo gets one vote, split between its languages, so one huge repo cannot swamp the rest. */
function rankLanguages(repos: RecapRawData['repos']) {
  const breakdowns = repos.map((r): [string, number][] => {
    const full = Object.entries(r.languages ?? {});
    return full.length ? full : r.language ? [[r.language, 1]] : [];
  });
  const hasCode = breakdowns.some((b) => b.some(([language]) => !MARKUP.has(language)));

  const tally = new Map<string, { score: number; count: number }>();
  for (const all of breakdowns) {
    const used = hasCode ? all.filter(([language]) => !MARKUP.has(language)) : all;
    const bytes = used.reduce((sum, [, n]) => sum + n, 0);
    if (!bytes) continue;
    for (const [language, n] of used) {
      const entry = tally.get(language) ?? { score: 0, count: 0 };
      entry.score += n / bytes;
      entry.count += 1;
      tally.set(language, entry);
    }
  }

  const total = [...tally.values()].reduce((sum, v) => sum + v.score, 0);
  return [...tally.entries()]
    .sort(([a, x], [b, y]) => y.score - x.score || y.count - x.count || a.localeCompare(b))
    .slice(0, 5)
    .map(([language, v]) => ({ language, count: v.count, share: Math.round((v.score / total) * 100) }));
}

export function computeRecap(raw: RecapRawData, now: Date = new Date()): RecapStats {
  const year = raw.year;
  const profile = raw.profile;
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const yearStart = Date.UTC(year, 0, 1);
  const yearEnd = Date.UTC(year, 11, 31);
  const rangeEnd = Math.min(todayUtc, yearEnd);
  const daysInRange = Math.max(1, Math.floor((rangeEnd - yearStart) / DAY_MS) + 1);

  // Keep only days inside the elapsed part of the year.
  const days = raw.days.filter((d) => {
    const t = parseDay(d.date);
    return t >= yearStart && t <= rangeEnd;
  });

  const monthly = new Array(12).fill(0);
  const weekday = new Array(7).fill(0);
  let total = 0;
  let activeDays = 0;
  let busiestDay: { date: string; count: number } | undefined;

  let run = 0;
  let runStart = '';
  let best = { length: 0, start: undefined as string | undefined, end: undefined as string | undefined };
  let prevT = -Infinity;

  for (const d of days) {
    const t = parseDay(d.date);
    total += d.count;
    monthly[new Date(t).getUTCMonth()] += d.count;
    weekday[weekdayIndex(d.date)] += d.count;
    if (d.count > 0) {
      activeDays++;
      if (!busiestDay || d.count > busiestDay.count) busiestDay = { date: d.date, count: d.count };
      if (t - prevT === DAY_MS && run > 0) {
        run++;
      } else {
        run = 1;
        runStart = d.date;
      }
      if (run > best.length) best = { length: run, start: runStart, end: d.date };
    } else {
      run = 0;
    }
    prevT = t;
  }

  // Current streak (ending today or yesterday, only meaningful for the running year).
  let currentStreak = 0;
  if (days.length) {
    let i = days.length - 1;
    if (days[i].count === 0 && parseDay(days[i].date) === todayUtc) i--; // today may not be done yet
    while (i >= 0 && days[i].count > 0) {
      currentStreak++;
      i--;
    }
  }

  const peak = Math.max(...monthly);
  const busiestMonth = total > 0 ? monthly.indexOf(peak) : -1;
  const wdPeak = Math.max(...weekday);
  const busiestWeekday = total > 0 ? weekday.indexOf(wdPeak) : 0;
  const weekendShare = total > 0 ? (weekday[5] + weekday[6]) / total : 0;

  // Heatmap levels: weeks (columns) × Mon-first weekdays (rows).
  const maxDay = days.reduce((mx, d) => Math.max(mx, d.count), 0);
  const levels: number[][] = [];
  if (raw.days.length) {
    const byDate = new Map(raw.days.map((d) => [d.date, d.count]));
    const firstOffset = weekdayIndex(`${year}-01-01`);
    const weeks = Math.ceil((firstOffset + (Math.floor((yearEnd - yearStart) / DAY_MS) + 1)) / 7);
    for (let w = 0; w < weeks; w++) {
      const col: number[] = [];
      for (let r = 0; r < 7; r++) {
        const idx = w * 7 + r - firstOffset;
        const t = yearStart + idx * DAY_MS;
        if (idx < 0 || t > yearEnd) {
          col.push(-1);
          continue;
        }
        const iso = new Date(t).toISOString().slice(0, 10);
        col.push(levelFor(byDate.get(iso) ?? 0, maxDay));
      }
      levels.push(col);
    }
  }

  // Repos: languages among repos pushed or created in the year, top repos by stars.
  const inYear = (iso?: string) => !!iso && iso.startsWith(`${year}-`);
  const activeRepos = raw.repos.filter((r) => !r.isFork && (inYear(r.pushedAt) || inYear(r.createdAt)));
  const languages = rankLanguages(activeRepos);

  const topRepos = [...raw.repos]
    .filter((r) => !r.isFork)
    .sort((a, b) => b.stars - a.stars || b.forks - a.forks)
    .slice(0, 3);

  const newRepos = raw.repos.filter((r) => !r.isFork && inYear(r.createdAt)).length;

  const activeRatio = activeDays / daysInRange;
  let persona: RecapStats['persona'];
  if (total === 0) {
    persona = { title: 'The Quiet Observer', blurb: 'No public contributions yet this year. The best commit is the next one.' };
  } else if (activeRatio >= 0.6) {
    persona = { title: 'The Consistent Builder', blurb: 'You showed up on most days of the year. Consistency beats intensity.' };
  } else if (best.length >= 30) {
    persona = { title: 'The Streak Machine', blurb: `A ${best.length}-day streak is serious discipline.` };
  } else if (weekendShare >= 0.4) {
    persona = { title: 'The Weekend Warrior', blurb: 'Saturdays and Sundays are when your best code ships.' };
  } else if (busiestDay && total >= 50 && busiestDay.count >= total * 0.1) {
    persona = { title: 'The Sprinter', blurb: 'You code in intense bursts and make every sprint count.' };
  } else if (weekendShare <= 0.12) {
    persona = { title: 'The Weekday Professional', blurb: 'Clean 9-to-5 energy: your commits land Monday to Friday.' };
  } else {
    persona = { title: 'The Steady Contributor', blurb: 'A healthy rhythm of contributions throughout the year.' };
  }

  return {
    login: profile?.login ?? '',
    name: profile?.name ?? profile?.login ?? '',
    avatarUrl: profile?.avatarUrl ?? '',
    year,
    total,
    activeDays,
    daysInRange,
    activePercent: Math.round(activeRatio * 100),
    longestStreak: best,
    currentStreak,
    busiestDay,
    monthly,
    busiestMonth,
    weekday,
    busiestWeekday,
    weekendShare,
    avgPerActiveDay: activeDays > 0 ? Math.round((total / activeDays) * 10) / 10 : 0,
    languages,
    topRepos,
    newRepos,
    starsOnTopRepos: topRepos.reduce((s, r) => s + r.stars, 0),
    prsOpened: raw.prsOpened,
    prsMerged: raw.prsMerged,
    commits: raw.commits,
    followers: profile?.followers ?? 0,
    persona,
    levels,
    hasPublicData: raw.days.length > 0,
  };
}
