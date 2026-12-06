import React, { useState } from 'react';
import { ExternalLink, GitCommitHorizontal, Users, MapPin, Clapperboard } from 'lucide-react';
import type { LeaderboardEntry } from '../../types/index.ts';

interface LeaderboardListProps {
  title: string;
  subtitle: string;
  entries: LeaderboardEntry[];
  onInspect: (login: string) => void;
  onRecap: (login: string) => void;
  initialVisible?: number;
}

const MEDAL = ['bg-amber-400 text-amber-950', 'bg-neutral-300 text-neutral-800', 'bg-orange-400 text-orange-950'];

export const LeaderboardList: React.FC<LeaderboardListProps> = ({
  title, subtitle, entries, onInspect, onRecap, initialVisible = 10,
}) => {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? entries : entries.slice(0, initialVisible);
  const max = entries[0]?.commits || 1;

  return (
    <section className="glass-panel rounded-2xl border border-black/10 dark:border-white/10 shadow-sm p-4 sm:p-6">
      <header className="mb-4">
        <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-neutral-900 dark:text-white">{title}</h3>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{subtitle}</p>
      </header>

      {entries.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400 py-8 text-center">
          No accounts matched the criteria for this period.
        </p>
      ) : (
        <ol className="space-y-2">
          {shown.map((e) => (
            <li
              key={e.login}
              className="rounded-xl bg-black/[0.035] dark:bg-white/[0.04] border border-black/5 dark:border-white/5 hover:border-black/15 dark:hover:border-white/15 transition-colors p-3"
            >
              {/* Line 1: who + how many commits */}
              <div className="flex items-center gap-3">
                <span
                  className={`w-8 h-8 shrink-0 rounded-lg text-xs font-extrabold flex items-center justify-center ${
                    e.rank <= 3 ? MEDAL[e.rank - 1] : 'bg-black/5 dark:bg-white/10 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {e.rank}
                </span>
                <img
                  src={`${e.avatarUrl}${e.avatarUrl.includes('?') ? '&' : '?'}s=96`}
                  alt=""
                  loading="lazy"
                  width={44}
                  height={44}
                  className="w-11 h-11 rounded-xl object-cover ring-1 ring-black/10 dark:ring-white/15 shrink-0 bg-black/5 dark:bg-white/10"
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onInspect(e.login)}
                    className="block max-w-full text-left text-sm sm:text-[15px] font-bold leading-tight text-neutral-900 dark:text-white line-clamp-2 break-words hover:underline"
                    title={`Inspect @${e.login}`}
                  >
                    {e.name}
                  </button>
                  <div className="mt-0.5 text-xs font-mono text-neutral-500 dark:text-neutral-400 truncate">@{e.login}</div>
                </div>
                <div className="text-right shrink-0 pl-1">
                  <div className="text-base sm:text-lg font-extrabold leading-none text-neutral-900 dark:text-white tabular-nums">
                    {e.commits.toLocaleString()}
                  </div>
                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    commits
                  </div>
                </div>
              </div>

              {/* Activity bar */}
              <div className="mt-3 h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden" aria-hidden="true">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(4, (e.commits / max) * 100)}%` }} />
              </div>

              {/* Line 2: details + actions */}
              <div className="mt-3 flex items-center justify-between gap-x-3 gap-y-2 flex-wrap">
                <div className="flex items-center gap-x-3 gap-y-1 flex-wrap min-w-0 text-xs text-neutral-600 dark:text-neutral-300">
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <Users className="w-3.5 h-3.5 text-neutral-400" />
                    <span className="font-semibold tabular-nums">{e.followers.toLocaleString()}</span>
                    <span className="text-neutral-400">followers</span>
                  </span>
                  {e.location && (
                    <span className="inline-flex items-center gap-1 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-neutral-400" />
                      <span className="truncate max-w-[180px] sm:max-w-[240px]">{e.location}</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={e.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 min-h-[34px] text-xs font-semibold rounded-lg border border-black/10 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    Profile <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onRecap(e.login)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[34px] text-xs font-semibold rounded-lg border border-black/10 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <Clapperboard className="w-3 h-3" /> Recap
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {entries.length > initialVisible && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-4 w-full min-h-[44px] text-sm font-semibold rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          {expanded ? 'Show top 10 only' : `Show all ${entries.length}`}
        </button>
      )}
    </section>
  );
};
