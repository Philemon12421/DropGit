import React, { useEffect, useRef, useState } from 'react';
import { Search, ArrowRight, Loader2, XCircle, Info } from 'lucide-react';
import { ToolTabs } from '../ToolTabs.tsx';
import { RecapViewer } from './RecapViewer.tsx';
import { Confetti } from './Confetti.tsx';
import { HoorayPopup } from './HoorayPopup.tsx';
import { recapSound } from '../../services/recapSound.ts';
import { currentSeason, defaultRecapYear } from '../../services/recapSeason.ts';
import { loadRecapData } from '../../services/recap.ts';
import { computeRecap } from '../../services/recapStats.ts';
import { extractUsernameFromInput, isValidGitHubUsername } from '../../services/githubUser.ts';
import type { AppTab, RecapStats } from '../../types/index.ts';

interface RecapPageProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  initialUsername?: string;
  initialYear?: number;
  autoRun?: boolean;
}

const FIRST_YEAR = 2008;

export const RecapPage: React.FC<RecapPageProps> = ({
  activeTab,
  onChangeTab,
  initialUsername = '',
  initialYear,
  autoRun = false,
}) => {
  const thisYear = new Date().getFullYear();
  const [input, setInput] = useState(initialUsername);
  const [year, setYear] = useState(initialYear && initialYear >= FIRST_YEAR && initialYear <= thisYear ? initialYear : defaultRecapYear());
  const season = currentSeason();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<RecapStats | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [burst, setBurst] = useState({ key: 0, intensity: 1 });
  const fire = (big: boolean) => setBurst((b) => ({ key: b.key + 1, intensity: big ? 1 : 0.5 }));
  const ranFor = useRef<string>('');

  const run = async (rawUser = input, y = year) => {
    const login = extractUsernameFromInput(rawUser);
    if (!login) return;
    recapSound.unlock(); // we are inside a click/submit gesture: allow audio later
    if (!isValidGitHubUsername(login)) {
      setError('That does not look like a valid GitHub username.');
      return;
    }
    setLoading(true);
    setError(null);
    setNote(null);
    setStats(null);
    const raw = await loadRecapData(login, y);
    setLoading(false);
    if (!raw.success) {
      setError(raw.error || 'Could not build your recap.');
      return;
    }
    const computed = computeRecap(raw);
    setStats(computed);
    setStarted(false);
    fire(true);
    recapSound.chime();
    if (raw.daysSource === 'none') {
      setNote("We couldn't read this account's contribution calendar, so the activity slides are limited. Repository data is still included.");
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'recap');
      url.searchParams.set('recap', login);
      url.searchParams.set('year', String(y));
      window.history.replaceState(null, '', url.toString());
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const key = `${initialUsername}:${initialYear}`;
    if (autoRun && initialUsername && ranFor.current !== key) {
      ranFor.current = key;
      setInput(initialUsername);
      run(initialUsername, year);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun, initialUsername, initialYear]);

  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i);

  return (
    <section className="relative pt-6 pb-20 md:pt-10 md:pb-28">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <ToolTabs activeTab={activeTab} onChangeTab={onChangeTab} />

        <div className="text-center max-w-2xl mx-auto mb-8">
          <div className="text-[11px] sm:text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400 mb-3 uppercase">
            DropGit Recap · {season?.label ?? 'Your year in code'}
          </div>
          <h2 className="recap-title text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-900 dark:text-white mb-4 pb-1">
            {season?.label === 'Mid-year recap' ? 'Your GitHub Year So Far' : 'Your GitHub Year, in Slides'}
          </h2>
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed text-balance">
            Enter a GitHub username and we turn the year into swipeable slides: contributions,
            streaks, busiest month, languages and top repos. Download them as images or share the link.
          </p>
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); run(); }}
          className="max-w-2xl mx-auto glass-panel rounded-2xl p-2 sm:p-2.5 shadow-xl border border-black/10 dark:border-white/10 mb-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <Search className="w-5 h-5 ml-3 text-neutral-400 shrink-0" />
              <span className="text-neutral-400 font-mono text-sm select-none hidden sm:inline">github.com/</span>
              <input
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="username"
                aria-label="GitHub username"
                className="flex-1 min-w-0 bg-transparent py-2.5 text-sm sm:text-base font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={year}
                onChange={(e) => setYear(parseInt(e.target.value, 10))}
                aria-label="Year"
                className="min-h-[44px] px-3 rounded-xl bg-black/5 dark:bg-white/10 text-sm font-semibold text-neutral-900 dark:text-white border border-transparent focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              >
                {years.map((y) => (
                  <option key={y} value={y} className="text-black">{y}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-sm font-semibold text-white dark:text-black bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-100 disabled:opacity-50 rounded-xl transition-all shadow-sm active:scale-95 whitespace-nowrap"
              >
                {loading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /><span>Building…</span></>
                ) : (
                  <><span>Create recap</span><ArrowRight className="w-4 h-4" /></>
                )}
              </button>
            </div>
          </div>
        </form>

        {loading && (
          <div className="max-w-md mx-auto p-10 rounded-2xl glass-panel text-center">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-neutral-900 dark:text-white mb-4" />
            <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
              Reading {year} activity for @{extractUsernameFromInput(input)}…
            </p>
          </div>
        )}

        {error && !loading && (
          <div role="alert" className="max-w-2xl mx-auto mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm flex items-start gap-3">
            <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {note && !loading && (
          <div className="max-w-2xl mx-auto mb-6 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-sm flex items-start gap-3">
            <Info className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{note}</span>
          </div>
        )}

        {stats && !loading && started && (
          <>
            <RecapViewer stats={stats} onReset={() => { setStats(null); setNote(null); setStarted(false); }} onCelebrate={fire} />
            <p className="max-w-lg mx-auto mt-2 text-center text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Based on public activity. To include private work, turn on “Private contributions” in your GitHub profile settings.
            </p>
          </>
        )}

        {stats && !loading && !started && (
          <HoorayPopup
            stats={stats}
            onStart={() => {
              recapSound.unlock();
              recapSound.chime();
              fire(false);
              setStarted(true);
            }}
          />
        )}

        {!stats && !loading && !error && (
          <div className="max-w-md mx-auto text-center text-xs text-neutral-500 dark:text-neutral-400">
            Try{' '}
            {['torvalds', 'gaearon', 'sindresorhus'].map((u, i) => (
              <React.Fragment key={u}>
                {i > 0 && ', '}
                <button type="button" onClick={() => { setInput(u); run(u); }} className="font-semibold underline underline-offset-2 hover:text-neutral-900 dark:hover:text-white">
                  @{u}
                </button>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
      <Confetti fireKey={burst.key} intensity={burst.intensity} />
    </section>
  );
};
