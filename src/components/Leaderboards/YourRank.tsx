import React, { useEffect, useState } from 'react';
import { Search, Loader2, Target, Trophy, Clapperboard, ExternalLink, Globe2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { fetchRank } from '../../services/rank.ts';
import { currentSeason } from '../../services/recapSeason.ts';
import { fetchLeaderboard } from '../../services/leaderboard.ts';
import { flagEmoji } from '../../data/countries.ts';
import type { LeaderboardEntry, LeaderboardResponse, RankPlacement, RankResponse } from '../../types/index.ts';

interface YourRankProps {
  onRecap: (login: string) => void;
  onShowCountry: (code: string) => void;
}

const KEY = 'dropgit_my_login';
const fmt = (n: number) => n.toLocaleString();

/** Where would `commits` sit in this list? Mirrors the server's list rules. */
function placeIn(list: LeaderboardEntry[] | undefined, commits: number, eligible: boolean): RankPlacement {
  if (!list) return { available: false };
  const ahead = list.filter((e) => e.commits > commits).length;
  const full = list.length >= 100;
  const last = list[list.length - 1];
  const inside = eligible && commits > 0 && (!full || commits >= (last?.commits ?? 0));
  const above = ahead > 0 ? list[ahead - 1] : undefined;
  return {
    available: true,
    listSize: list.length,
    rank: inside ? ahead + 1 : null,
    commitsToNext: above ? Math.max(1, above.commits - commits + 1) : 0,
    nextLogin: above?.login ?? null,
    nextRank: above?.rank ?? null,
    commitsToEnter: !inside && full && last ? Math.max(1, last.commits - commits + 1) : 0,
    leaderCommits: list[0]?.commits ?? 0,
  };
}

const Place: React.FC<{ label: React.ReactNode; p: RankPlacement; eligible: boolean; loading: boolean }> = ({ label, p, eligible, loading }) => {
  if (!p.available) {
    return (
      <div className="rounded-xl bg-black/[0.035] dark:bg-white/[0.04] p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{label}</div>
        <div className="mt-1 text-sm text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1.5">
          {loading ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking the list…</> : 'List not available yet'}
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-xl bg-black/[0.035] dark:bg-white/[0.04] p-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">{label}</div>
      {p.rank ? (
        <>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold tabular-nums text-neutral-900 dark:text-white">#{p.rank}</span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">of {p.listSize}</span>
          </div>
          {p.nextLogin ? (
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
              <b className="tabular-nums">{fmt(p.commitsToNext)}</b> more contributions to pass <span className="font-mono">@{p.nextLogin}</span> (#{p.nextRank})
            </p>
          ) : (
            <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">You lead this list 🎉</p>
          )}
        </>
      ) : (
        <>
          <div className="mt-1 text-lg font-extrabold text-neutral-900 dark:text-white">Not in the top {p.listSize || 100}</div>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
            {!eligible
              ? 'See below for what is needed to be listed.'
              : p.commitsToEnter > 0
                ? <><b className="tabular-nums">{fmt(p.commitsToEnter)}</b> more contributions to enter the list.</>
                : 'Not listed yet.'}
          </p>
        </>
      )}
    </div>
  );
};

const Window: React.FC<{ title: string; commits: number; country: RankPlacement; world: RankPlacement; countryName?: string; eligible: boolean; loading: boolean }> = ({ title, commits, country, world, countryName, eligible, loading }) => (
  <div>
    <div className="flex items-baseline justify-between mb-2">
      <h4 className="text-sm font-bold text-neutral-900 dark:text-white">{title}</h4>
      <span className="text-xs text-neutral-500 dark:text-neutral-400"><b className="tabular-nums text-neutral-900 dark:text-white">{fmt(commits)}</b> contributions</span>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <Place label={countryName || 'Country'} p={country} eligible={eligible} loading={loading} />
      <Place label={<span className="inline-flex items-center gap-1"><Globe2 className="w-3 h-3" /> Worldwide</span>} p={world} eligible={eligible} loading={loading} />
    </div>
  </div>
);

export const YourRank: React.FC<YourRankProps> = ({ onRecap, onShowCountry }) => {
  const [login, setLogin] = useState('');
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<RankResponse | null>(null);
  const [lists, setLists] = useState<{ country?: LeaderboardResponse; world?: LeaderboardResponse }>({});
  const [listsLoading, setListsLoading] = useState(false);
  const [listError, setListError] = useState('');

  useEffect(() => {
    try { const v = localStorage.getItem(KEY); if (v) setLogin(v); } catch { /* ignore */ }
  }, []);

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const name = login.trim().replace(/^@/, '');
    if (!name || loading) return;
    setLoading(true);
    setRes(null);
    setLists({}); setListError('');
    const r = await fetchRank(name, 'auto');
    setRes(r);
    setLoading(false);
    if (!r.success) return;
    try { localStorage.setItem(KEY, name); } catch { /* ignore */ }

    // Your own numbers are already on screen; now place them against the lists (these can take a while to build)
    setListsLoading(true);
    const [country, world] = await Promise.all([
      r.country ? fetchLeaderboard(r.country.code) : Promise.resolve(undefined),
      fetchLeaderboard('world'),
    ]);
    setLists({ country, world });
    if (country && !country.success) setListError(country.error || 'The country list could not be loaded.');
    setListsLoading(false);
  };

  const minFollowers = res?.minFollowers ?? 15;
  const followers = res?.user?.followers ?? 0;
  const yearCommits = res?.year?.commits ?? 0;
  const pct = Math.min(100, Math.round((followers / minFollowers) * 100));

  return (
    <div className="glass-panel rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:p-6 mb-8 shadow-sm">
      <div className="flex items-center gap-2 mb-1">
        <Target className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
        <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-neutral-900 dark:text-white">Your rank</h3>
      </div>
      <p className="text-sm text-neutral-600 dark:text-neutral-300 mb-4">
        Enter any GitHub username to see where it stands, even if it isn’t in the lists below. We find the country from the profile.
      </p>

      <form onSubmit={run} className="flex flex-col sm:flex-row gap-2">
        <label className="relative flex-1">
          <span className="sr-only">GitHub username</span>
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder="GitHub username"
            autoCapitalize="off" autoCorrect="off" spellCheck={false}
            className="w-full min-h-[48px] pl-10 pr-3 text-sm sm:text-base rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none focus:ring-2 focus:ring-emerald-500/50"
          />
        </label>
        <button
          type="submit"
          disabled={!login.trim() || loading}
          className="min-h-[48px] px-6 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-black disabled:opacity-50 active:scale-[0.99] transition"
        >
          {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Checking…</> : <><Trophy className="w-4 h-4" /> Find my rank</>}
        </button>
      </form>

      {loading && <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">Checking your profile…</p>}

      {res && !res.success && (
        <div role="alert" className="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200 text-sm flex gap-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{res.error}</span>
        </div>
      )}

      {res?.success && res.user && res.year && res.half && (
        <div className="mt-5 space-y-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <img src={`${res.user.avatarUrl}${res.user.avatarUrl.includes('?') ? '&' : '?'}s=96`} alt="" width={48} height={48} className="w-12 h-12 rounded-full ring-1 ring-black/10 dark:ring-white/15" />
            <div className="min-w-0 flex-1 basis-40">
              <div className="font-bold text-neutral-900 dark:text-white truncate">{res.user.name}</div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                @{res.user.login}{res.user.location ? ` · ${res.user.location}` : ''}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <a href={res.user.htmlUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-xs font-semibold rounded-lg border border-black/10 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10">
                Profile <ExternalLink className="w-3 h-3" />
              </a>
              {currentSeason() && (
                <button type="button" onClick={() => onRecap(res.user!.login)} className="inline-flex items-center gap-1 px-2.5 min-h-[34px] text-xs font-semibold rounded-lg border border-black/10 dark:border-white/15 text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10">
                  <Clapperboard className="w-3 h-3" /> Recap
                </button>
              )}
            </div>
          </div>

          {/* Progress to the follower requirement */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-1">
                {res.eligible && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                {fmt(followers)} / {fmt(minFollowers)} followers · {fmt(yearCommits)} contributions in 12 months
              </span>
              <span className="tabular-nums text-neutral-500 dark:text-neutral-400">{pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-emerald-500 transition-all duration-700" style={{ width: `${Math.max(2, pct)}%` }} />
            </div>
            {res.reason && <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">{res.reason}</p>}
          </div>

          {res.country ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Placed in {flagEmoji(res.country.code)} <b className="text-neutral-800 dark:text-neutral-200">{res.country.name}</b>
              {res.country.detected ? ' (from your profile)' : ''} ·{' '}
              <button type="button" onClick={() => onShowCountry(res.country!.code)} className="underline underline-offset-2 font-semibold hover:text-neutral-900 dark:hover:text-white">
                see its list
              </button>
            </p>
          ) : (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              We couldn’t tell your country: the profile has no location, website domain or bio naming one. Add it to your GitHub profile to be placed.
            </p>
          )}

          <div className="grid gap-5 md:grid-cols-2">
            <Window title="Last 12 months" commits={res.year.commits} country={placeIn(lists.country?.success ? lists.country.year : undefined, res.year.commits, !!res.eligible)} world={placeIn(lists.world?.success ? lists.world.year : undefined, res.year.commits, !!res.eligible)} countryName={res.country?.name} eligible={!!res.eligible} loading={listsLoading} />
            <Window title="Last 6 months" commits={res.half.commits} country={placeIn(lists.country?.success ? lists.country.half : undefined, res.half.commits, !!res.eligible)} world={placeIn(lists.world?.success ? lists.world.half : undefined, res.half.commits, !!res.eligible)} countryName={res.country?.name} eligible={!!res.eligible} loading={listsLoading} />
          </div>
          {listError && !listsLoading && <p className="text-xs text-amber-700 dark:text-amber-300">Couldn’t place you in the list just now: {listError}</p>}
        </div>
      )}
    </div>
  );
};
