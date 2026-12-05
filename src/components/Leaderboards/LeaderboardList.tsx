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
              className="rounded-xl bg-black/[0.035] dark:bg-white/[0.04] border border-black/5 dark:border-white/5 hover:border-black/15 dark:hover:border-white/15 transition-colors p-2.5 sm:p-3"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`w-7 h-7 shrink-0 rounded-lg text-xs font-extrabold flex items-center justify-center ${
                    e.rank <= 3 ? MEDAL[e.rank - 1] : 'bg-black/5 dark:bg-white/10 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {e.rank}
                </span>
                <img
                  src={`${e.avatarUrl}${e.avatarUrl.includes('?') ? '&' : '?'}s=96`}
                  alt=""
                  loading="lazy"
                  width={40}
                  height={40}
                  className="w-10 h-10 rounded-xl object-cover ring-1 ring-black/10 dark:ring-white/15 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onInspect(e.login)}
                    className="block max-w-full text-left text-sm font-bold text-neutral-900 dark:text-white truncate hover:underline"
                    title={`Inspect @${e.login}`}
                  >
                    {e.name}
                  </button>
                  <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span className="font-mono">@{e.login}</span>
                    {e.location && (
                      <span className="inline-flex items-center gap-0.5 min-w-0">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[140px] sm:max-w-[220px]">{e.location}</span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1 text-sm font-extrabold text-neutral-900 dark:text-white">
                    <GitCommitHorizontal className="w-4 h-4 text-emerald-500" />
                    {e.commits.toLocaleString()}
                  </div>
                  <div className="inline-flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <Users className="w-3 h-3" />
                    {e.followers.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="mt-2 pl-10 sm:pl-10 flex items-center gap-3">
                <div className="flex-1 h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden" aria-hidden="true">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(4, (e.commits / max) * 100)}%` }} />
                </div>
                <a
                  href={e.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 hover:underline whitespace-nowrap py-1"
                >
                  Profile <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => onRecap(e.login)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 hover:underline whitespace-nowrap py-1"
                >
                  <Clapperboard className="w-3 h-3" /> Recap
                </button>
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
