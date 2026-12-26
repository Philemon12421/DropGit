// When Year Recap is offered in the menus. Edit SEASONS to change the dates or add an occasion.
// Dates come from the visitor's own clock. Shared recap links keep working all year.

import { easter } from './recapGreeting.ts';

export interface Season {
  label: string; // shown above the page title
  year: number; // the year a recap covers by default
}

interface SeasonRule {
  label: string;
  /** Inclusive [month, day] bounds. A window may wrap past 31 December. */
  window: (year: number) => [[number, number], [number, number]];
  /** Which year to recap, given today's year and month (1–12). */
  recapYear: (year: number, month: number) => number;
}

const thisYear = (y: number) => y;
const lastYear = (y: number) => y - 1;

const SEASONS: SeasonRule[] = [
  { label: 'Year-end recap', window: () => [[11, 1], [1, 31]], recapYear: (y, m) => (m === 1 ? y - 1 : y) },
  { label: 'Valentine\u2019s recap', window: () => [[2, 7], [2, 15]], recapYear: lastYear },
  {
    label: 'Easter recap',
    window: (y) => {
      const at = (offset: number): [number, number] => {
        const d = easter(y);
        d.setDate(d.getDate() + offset);
        return [d.getMonth() + 1, d.getDate()];
      };
      return [at(-2), at(1)]; // Good Friday → Easter Monday
    },
    recapYear: thisYear,
  },
  { label: 'Mid-year recap', window: () => [[6, 15], [7, 15]], recapYear: thisYear },
  { label: 'Programmers\u2019 Day recap', window: () => [[9, 11], [9, 15]], recapYear: thisYear },
  { label: 'Hacktoberfest recap', window: () => [[10, 1], [10, 31]], recapYear: thisYear },
];

export function currentSeason(now: Date = new Date()): Season | null {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const today = m * 100 + now.getDate();
  for (const rule of SEASONS) {
    const [[fm, fd], [tm, td]] = rule.window(y);
    const from = fm * 100 + fd;
    const to = tm * 100 + td;
    const inside = from <= to ? today >= from && today <= to : today >= from || today <= to;
    if (inside) return { label: rule.label, year: rule.recapYear(y, m) };
  }
  return null;
}

/** Year to preselect. Outside a season (a direct link), early months still mean last year. */
export function defaultRecapYear(now: Date = new Date()): number {
  return currentSeason(now)?.year ?? (now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear());
}
