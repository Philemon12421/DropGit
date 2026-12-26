import React, { useEffect, useMemo, useState } from 'react';
import { Search, Globe2, Loader2, AlertTriangle, ShieldCheck, CalendarClock, GitCommitHorizontal } from 'lucide-react';
import { ToolTabs } from '../ToolTabs.tsx';
import { LeaderboardList } from './LeaderboardList.tsx';
import { YourRank } from './YourRank.tsx';
import { COUNTRIES, flagEmoji } from '../../data/countries.ts';
import { fetchLeaderboard } from '../../services/leaderboard.ts';
import type { AppTab, LeaderboardResponse } from '../../types/index.ts';

interface LeaderboardsPageProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  onInspectUser: (login: string) => void;
  onRecapUser: (login: string) => void;
}

const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');

function useLeaderboard(scope: string, nonce = 0) {
  const [state, setState] = useState<{ loading: boolean; data: LeaderboardResponse | null }>({ loading: true, data: null });
  useEffect(() => {
    let alive = true;
    setState({ loading: true, data: null });
    fetchLeaderboard(scope).then((data) => alive && setState({ loading: false, data }));
    return () => { alive = false; };
  }, [scope, nonce]);
  return state;
}

const Skeleton: React.FC = () => (
  <div className="glass-panel rounded-2xl border border-black/10 dark:border-white/10 p-6">
    <div className="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400 mb-4">
      <Loader2 className="w-4 h-4 animate-spin" /> Ranking developers… the first load of a country can take a minute.
    </div>
    <div className="space-y-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-[68px] rounded-xl bg-black/5 dark:bg-white/5 animate-pulse" />
      ))}
    </div>
  </div>
);

const ErrorBox: React.FC<{ data: LeaderboardResponse; onRetry: () => void }> = ({ data, onRetry }) => (
  <div role="alert" className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200 text-sm flex items-start gap-3">
    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
    <div className="flex-1">
      <p className="font-semibold mb-1">This list isn’t ready yet</p>
      <p className="opacity-90 leading-relaxed">{data.error}</p>
      <button type="button" onClick={onRetry} className="mt-3 inline-flex items-center min-h-[40px] px-4 text-xs font-semibold rounded-lg bg-amber-500/20 hover:bg-amber-500/30 transition-colors">
        Try again
      </button>
    </div>
  </div>
);

interface ScopeSectionProps {
  heading: React.ReactNode;
  scope: string;
  onInspect: (l: string) => void;
  onRecap: (l: string) => void;
}

const ScopeSection: React.FC<ScopeSectionProps> = ({ heading, scope, onInspect, onRecap }) => {
  const [nonce, setNonce] = useState(0);
  const { loading, data } = useLeaderboard(scope, nonce);
  return (
    <div className="space-y-4">
      <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight text-neutral-900 dark:text-white">{heading}</h3>
      {loading && <Skeleton />}
      {!loading && data && !data.success && <ErrorBox data={data} onRetry={() => setNonce((n) => n + 1)} />}
      {!loading && data?.success && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6 items-start">
          <LeaderboardList
            idPrefix={`${data.scope || "lb"}-half`}
            title="Half year"
            subtitle={`Last 6 months · ${fmtDate(data.windows?.half.from)} – ${fmtDate(data.windows?.half.to)}`}
            entries={data.half || []}
            onInspect={onInspect}
            onRecap={onRecap}
          />
          <LeaderboardList
            idPrefix={`${data.scope || "lb"}-year`}
            title="Full year"
            subtitle={`Last 12 months · ${fmtDate(data.windows?.year.from)} – ${fmtDate(data.windows?.year.to)}`}
            entries={data.year || []}
            onInspect={onInspect}
            onRecap={onRecap}
          />
        </div>
      )}
    </div>
  );
};

export const LeaderboardsPage: React.FC<LeaderboardsPageProps> = ({ activeTab, onChangeTab, onInspectUser, onRecapUser }) => {
  const [code, setCode] = useState('GH');
  const [query, setQuery] = useState('');
  const country = COUNTRIES.find((c) => c.code === code)!;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q) : COUNTRIES;
  }, [query]);

  return (
    <section className="relative pt-6 pb-20 md:pt-10 md:pb-28">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <ToolTabs activeTab={activeTab} onChangeTab={onChangeTab} />

        <div className="text-center max-w-2xl mx-auto mb-8">
          <div className="text-[11px] sm:text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400 mb-3 uppercase">
            Leaderboards · {COUNTRIES.length} countries + worldwide
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-900 dark:text-white mb-4">
            Top GitHub Contributors
          </h2>
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed text-balance">
            The most active popular developers, by contributions. Pick a country, or scroll for the worldwide list.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2 flex-wrap text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10"><ShieldCheck className="w-3.5 h-3.5" /> 15+ followers</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10"><CalendarClock className="w-3.5 h-3.5" /> Top 100 by yearly contributions</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/10"><GitCommitHorizontal className="w-3.5 h-3.5" /> Same total as your profile graph</span>
          </div>
        </div>

        <YourRank
          onRecap={onRecapUser}
          onShowCountry={(c) => { setCode(c); document.getElementById('lb-lists')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
        />

        {/* Country picker */}
        <div className="glass-panel rounded-2xl border border-black/10 dark:border-white/10 p-3 sm:p-4 mb-8">
          <div className="flex items-center gap-2 mb-3">
            <Search className="w-4 h-4 ml-1 text-neutral-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${COUNTRIES.length} countries`}
              aria-label="Search countries"
              className="flex-1 min-w-0 bg-transparent py-2 text-sm font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1" role="listbox" aria-label="Country">
            {filtered.length === 0 && <p className="text-xs text-neutral-500 py-2 px-1">No country matches “{query}”.</p>}
            {filtered.map((c) => (
              <button
                key={c.code}
                type="button"
                role="option"
                aria-selected={c.code === code}
                onClick={() => setCode(c.code)}
                className={`inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors border ${
                  c.code === code
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-black border-transparent'
                    : 'bg-black/5 dark:bg-white/5 border-black/5 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:border-black/20 dark:hover:border-white/20'
                }`}
              >
                <span aria-hidden="true">{flagEmoji(c.code)}</span>
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div id="lb-lists" className="space-y-12">
          <ScopeSection
            heading={<>{flagEmoji(country.code)} {country.name}</>}
            scope={country.code}
            onInspect={onInspectUser}
            onRecap={onRecapUser}
          />
          <ScopeSection
            heading={<span className="inline-flex items-center gap-2"><Globe2 className="w-6 h-6" /> Worldwide</span>}
            scope="world"
            onInspect={onInspectUser}
            onRecap={onRecapUser}
          />
        </div>

        <p className="mt-10 text-center text-xs text-neutral-500 dark:text-neutral-400 max-w-2xl mx-auto leading-relaxed">
          GitHub has no country field, so people are placed by their profile location (including cities and regions), a local website or e-mail domain (like .com.gh), or a country named in their bio or company. Accounts with none of these can't be placed. To be listed you need at least 15 followers. Ranking uses the total on your GitHub contribution graph for the last 12 months, which includes commits, pull requests, issues and reviews, plus private activity if you choose to show it. Like committers.top, each list is built from the most-followed accounts of a place, so very small accounts in big countries can be missed. Automation-like volumes (over 10,000) and profiles that list many countries are left out.
          Lists refresh every few hours.
        </p>
      </div>
    </section>
  );
};
