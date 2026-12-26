import React, { useEffect, useMemo, useState } from 'react';
import { Search, Clapperboard, ExternalLink } from 'lucide-react';
import type { LeaderboardEntry } from '../../types/index.ts';
import { currentSeason } from '../../services/recapSeason.ts';

interface LeaderboardListProps {
  title: string;
  subtitle: string;
  entries: LeaderboardEntry[];
  onInspect: (login: string) => void;
  onRecap: (login: string) => void;
  /** Used to make row anchors unique when several lists share one page (e.g. "gh-year"). */
  idPrefix?: string;
  initialVisible?: number;
}

const MEDAL = ['bg-amber-400 text-amber-950', 'bg-neutral-300 text-neutral-800', 'bg-orange-400 text-orange-950'];

/** Compact ranked table in the style of committers.top: rank · picture · user · contributions. */
export const LeaderboardList: React.FC<LeaderboardListProps> = ({
  title, subtitle, entries, onInspect, onRecap, idPrefix = 'lb', initialVisible = 25,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [flash, setFlash] = useState<string | null>(null);

  const q = query.trim().replace(/^@/, '').toLowerCase();
  const filtered = useMemo(
    () => (q ? entries.filter((e) => e.login.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)) : entries),
    [entries, q],
  );
  const shown = q || expanded ? filtered : filtered.slice(0, initialVisible);
  const max = entries[0]?.commits || 1;

  // Deep link: /#sedegah scrolls to and highlights that user (like committers.top/ghana#user)
  useEffect(() => {
    const login = decodeURIComponent(window.location.hash.replace(/^#/, '')).toLowerCase();
    if (!login) return;
    const hit = entries.find((e) => e.login.toLowerCase() === login);
    if (!hit) return;
    setExpanded(true);
    setFlash(hit.login);
    const t = window.setTimeout(() => {
      document.getElementById(`${idPrefix}-${hit.login}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 150);
    const t2 = window.setTimeout(() => setFlash(null), 3500);
    return () => { window.clearTimeout(t); window.clearTimeout(t2); };
  }, [entries, idPrefix]);

  return (
    <section className="glass-panel rounded-2xl border border-black/10 dark:border-white/10 shadow-sm p-3 sm:p-5">
      <header className="mb-3 px-1">
        <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-neutral-900 dark:text-white">{title}</h3>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{subtitle}</p>
      </header>

      {entries.length > 0 && (
        <label className="relative block mb-3">
          <span className="sr-only">Find a user in this list</span>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
            placeholder="Find a user…"
            inputMode="search"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full min-h-[40px] pl-9 pr-3 text-sm rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none focus:ring-2 focus:ring-emerald-500/50"
          />
        </label>
      )}

      {entries.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400 py-8 text-center">
          No accounts matched the criteria for this period.
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400 py-6 text-center">No one in this list matches “{query}”.</p>
      ) : (
        <div role="table" aria-label={title} className="text-sm">
          <div
            role="row"
            className="grid grid-cols-[2.25rem_2.5rem_minmax(0,1fr)_auto] sm:grid-cols-[2.75rem_2.75rem_minmax(0,1fr)_6rem_auto] gap-x-3 px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-neutral-400 border-b border-black/10 dark:border-white/10"
          >
            <span role="columnheader">Rank</span>
            <span role="columnheader" className="sr-only sm:not-sr-only">Pic</span>
            <span role="columnheader" className="col-span-1">User</span>
            <span role="columnheader" className="hidden sm:block text-right">Followers</span>
            <span role="columnheader" className="text-right">Contribs</span>
          </div>

          <ol>
            {shown.map((e) => (
              <li
                key={e.login}
                id={`${idPrefix}-${e.login}`}
                role="row"
                className={`group grid grid-cols-[2.25rem_2.5rem_minmax(0,1fr)_auto] sm:grid-cols-[2.75rem_2.75rem_minmax(0,1fr)_6rem_auto] items-center gap-x-3 px-2 py-2 border-b border-black/5 dark:border-white/5 last:border-0 transition-colors scroll-mt-24 ${
                  flash === e.login
                    ? 'bg-emerald-500/15 ring-1 ring-emerald-500/50 rounded-lg'
                    : 'hover:bg-black/[0.035] dark:hover:bg-white/[0.04]'
                }`}
              >
                <span
                  role="cell"
                  className={`w-7 h-7 rounded-md text-[11px] font-extrabold flex items-center justify-center tabular-nums ${
                    e.rank <= 3 ? MEDAL[e.rank - 1] : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  {e.rank}
                </span>

                <img
                  role="cell"
                  src={`${e.avatarUrl}${e.avatarUrl.includes('?') ? '&' : '?'}s=88`}
                  alt=""
                  loading="lazy"
                  width={40}
                  height={40}
                  className="w-10 h-10 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15 bg-black/5 dark:bg-white/10"
                />

                <div role="cell" className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onInspect(e.login)}
                    className="block max-w-full text-left font-bold leading-tight text-neutral-900 dark:text-white truncate hover:underline"
                    title={`Inspect @${e.login}`}
                  >
                    {e.login}
                  </button>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                    {e.name && e.name !== e.login ? e.name : ' '}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                    <a
                      href={e.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border border-black/10 dark:border-white/15 text-neutral-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Profile <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    {currentSeason() && (
                      <button
                        type="button"
                        onClick={() => onRecap(e.login)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border border-black/10 dark:border-white/15 text-neutral-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Clapperboard className="w-2.5 h-2.5" /> Recap
                      </button>
                    )}
                  </div>
                </div>

                <span role="cell" className="hidden sm:block text-right text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                  {e.followers.toLocaleString()}
                </span>

                <div role="cell" className="text-right min-w-[3.5rem]">
                  <div className="font-extrabold tabular-nums text-neutral-900 dark:text-white">{e.commits.toLocaleString()}</div>
                  <div className="mt-1 h-1 w-14 ml-auto rounded-full bg-black/5 dark:bg-white/10 overflow-hidden" aria-hidden="true">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(6, (e.commits / max) * 100)}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {!q && filtered.length > initialVisible && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 w-full min-h-[44px] text-sm font-semibold rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          {expanded ? `Show top ${initialVisible} only` : `Show all ${filtered.length}`}
        </button>
      )}
    </section>
  );
};
