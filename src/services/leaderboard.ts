import { COUNTRIES, findCountry, type Country } from '../../src/data/countries.ts';
import type { LeaderboardEntry, LeaderboardResponse } from '../../src/types/index.ts';

// Top-50 committers per country / worldwide.
//
// Criteria (as specified for DropGit):
//   • at least MIN_FOLLOWERS followers
//   • GitHub account at least MIN_ACCOUNT_AGE_YEARS years old
// Ranking: public commit contributions inside each window (last ~6 months, last ~12 months),
// taken from GitHub's GraphQL `contributionsCollection`. This needs a token (GITHUB_TOKEN).
//
// Candidate pool: GitHub user search sorted by followers (so "popular" accounts), several pages
// deep, then re-ranked by commits. Results are cached in memory (and by the CDN via headers).

export const MIN_FOLLOWERS = 10;
export const MIN_ACCOUNT_AGE_YEARS = 2;
export const LIST_SIZE = 50;
const PAGE_SIZE = 50;
const COUNTRY_PAGES = 4; // 200 candidates for the primary term
const SECONDARY_PAGES = 1;
const WORLD_PAGES = 6; // 300 candidates
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

type Candidate = {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
  location?: string;
  followers: number;
  createdAt: string;
  half: number;
  year: number;
};

const cache = new Map<string, { at: number; data: LeaderboardResponse }>();
const inflight = new Map<string, Promise<LeaderboardResponse>>();

const QUERY = /* GraphQL */ `
  query Leaderboard($q: String!, $after: String, $halfFrom: DateTime!, $yearFrom: DateTime!, $to: DateTime!) {
    search(query: $q, type: USER, first: ${PAGE_SIZE}, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        ... on User {
          login
          name
          avatarUrl
          url
          location
          createdAt
          followers { totalCount }
          half: contributionsCollection(from: $halfFrom, to: $to) { totalCommitContributions }
          year: contributionsCollection(from: $yearFrom, to: $to) { totalCommitContributions }
        }
      }
    }
  }
`;

function dateOnly(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

async function fetchPages(
  searchQuery: string,
  pages: number,
  token: string,
  windows: { halfFrom: string; yearFrom: string; to: string },
  fetchFn: typeof fetch
): Promise<Candidate[]> {
  const out: Candidate[] = [];
  let after: string | null = null;

  for (let i = 0; i < pages; i++) {
    const res = await fetchFn('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'DropGit-Leaderboards',
      },
      body: JSON.stringify({ query: QUERY, variables: { q: searchQuery, after, ...windows } }),
    });
    if (!res.ok) throw new Error(`GitHub GraphQL responded with HTTP ${res.status}`);
    const json: any = await res.json();
    const search = json?.data?.search;
    if (!search) {
      throw new Error(json?.errors?.[0]?.message || 'GitHub GraphQL returned no data');
    }
    for (const n of search.nodes || []) {
      if (!n || !n.login) continue; // organizations / non-user nodes come back as {}
      out.push({
        login: n.login,
        name: n.name || n.login,
        avatarUrl: n.avatarUrl,
        htmlUrl: n.url,
        location: n.location || undefined,
        followers: n.followers?.totalCount ?? 0,
        createdAt: n.createdAt,
        half: n.half?.totalCommitContributions ?? 0,
        year: n.year?.totalCommitContributions ?? 0,
      });
    }
    if (!search.pageInfo?.hasNextPage) break;
    after = search.pageInfo.endCursor;
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the free-text profile location mentions one of the country's terms as a whole word. */
export function locationMatches(location: string | undefined, country: Country): boolean {
  if (!location) return false;
  const loc = location.toLowerCase();
  return country.terms.some((t) => new RegExp(`(^|[^\\p{L}])${escapeRegExp(t.toLowerCase())}($|[^\\p{L}])`, 'u').test(loc));
}

export function rankCandidates(
  pool: Candidate[],
  nowMs: number,
  accept: (c: Candidate) => boolean = () => true
): { half: LeaderboardEntry[]; year: LeaderboardEntry[]; poolSize: number } {
  const cutoff = nowMs - MIN_ACCOUNT_AGE_YEARS * 365.25 * DAY_MS;
  const unique = new Map<string, Candidate>();
  for (const c of pool) {
    if (c.followers < MIN_FOLLOWERS) continue;
    if (new Date(c.createdAt).getTime() > cutoff) continue;
    if (/\[bot\]$/i.test(c.login)) continue;
    if (!accept(c)) continue;
    unique.set(c.login.toLowerCase(), c);
  }
  const eligible = [...unique.values()];

  const build = (key: 'half' | 'year'): LeaderboardEntry[] =>
    eligible
      .filter((c) => c[key] > 0)
      .sort((a, b) => b[key] - a[key] || b.followers - a.followers || a.login.localeCompare(b.login))
      .slice(0, LIST_SIZE)
      .map((c, i) => ({
        rank: i + 1,
        login: c.login,
        name: c.name,
        avatarUrl: c.avatarUrl,
        htmlUrl: c.htmlUrl,
        location: c.location,
        followers: c.followers,
        commits: c[key],
        accountAgeYears: Math.floor((nowMs - new Date(c.createdAt).getTime()) / (365.25 * DAY_MS)),
      }));

  return { half: build('half'), year: build('year'), poolSize: eligible.length };
}

async function compute(
  scope: string,
  token: string,
  fetchFn: typeof fetch,
  nowMs: number
): Promise<LeaderboardResponse> {
  const country = scope === 'world' ? undefined : findCountry(scope);
  if (scope !== 'world' && !country) {
    return { success: false, code: 'BAD_REQUEST', error: `Unknown country "${scope}".` };
  }

  const createdBefore = dateOnly(nowMs - MIN_ACCOUNT_AGE_YEARS * 365.25 * DAY_MS);
  const base = `type:user followers:>=${MIN_FOLLOWERS} created:<${createdBefore} sort:followers-desc`;
  const windows = {
    halfFrom: new Date(nowMs - 182 * DAY_MS).toISOString(),
    yearFrom: new Date(nowMs - 364 * DAY_MS).toISOString(), // GraphQL caps a window at one year
    to: new Date(nowMs).toISOString(),
  };

  let pool: Candidate[];
  if (country) {
    const batches = await Promise.all(
      country.terms.map((term, i) =>
        fetchPages(`location:"${term}" ${base}`, i === 0 ? COUNTRY_PAGES : SECONDARY_PAGES, token, windows, fetchFn)
      )
    );
    pool = batches.flat();
  } else {
    pool = await fetchPages(base, WORLD_PAGES, token, windows, fetchFn);
  }

  const ranked = rankCandidates(pool, nowMs, country ? (c) => locationMatches(c.location, country) : undefined);

  return {
    success: true,
    scope: country ? country.code : 'world',
    label: country ? country.name : 'Worldwide',
    generatedAt: new Date(nowMs).toISOString(),
    windows: {
      half: { from: windows.halfFrom, to: windows.to },
      year: { from: windows.yearFrom, to: windows.to },
    },
    criteria: { minFollowers: MIN_FOLLOWERS, minAccountAgeYears: MIN_ACCOUNT_AGE_YEARS },
    poolSize: ranked.poolSize,
    half: ranked.half,
    year: ranked.year,
  };
}

export async function getLeaderboard(
  scopeRaw: string,
  opts: { token?: string; fetchFn?: typeof fetch; now?: number } = {}
): Promise<LeaderboardResponse> {
  const scope = scopeRaw.trim().toLowerCase() === 'world' ? 'world' : scopeRaw.trim().toUpperCase();
  const token = opts.token;
  if (!token) {
    return {
      success: false,
      code: 'NO_TOKEN',
      error:
        'Leaderboards rank people by commit activity, which GitHub only exposes to authenticated requests. Set GITHUB_TOKEN on the server (any classic token with no scopes works).',
    };
  }

  const hit = cache.get(scope);
  const now = opts.now ?? Date.now();
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.data;

  const pending = inflight.get(scope);
  if (pending) return pending;

  const job = compute(scope, token, opts.fetchFn ?? fetch, now)
    .then((data) => {
      if (data.success) cache.set(scope, { at: now, data });
      return data;
    })
    .catch((err: any) => ({
      success: false as const,
      code: 'UPSTREAM' as const,
      error: err?.message || 'Failed to build leaderboard',
    }))
    .finally(() => inflight.delete(scope));

  inflight.set(scope, job);
  return job;
}

export function listCountries() {
  return COUNTRIES.map(({ code, name }) => ({ code, name }));
}

export function clearLeaderboardCache() {
  cache.clear();
  inflight.clear();
}
