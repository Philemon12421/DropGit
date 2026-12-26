import { COUNTRIES, findCountry, tldFor, type Country } from '../../src/data/countries.ts';
import type { LeaderboardEntry, LeaderboardResponse } from '../../src/types/index.ts';

// Top 100 contributors per country / worldwide.
//
// Criteria (as specified for DropGit):
//   • at least MIN_FOLLOWERS followers
//   • ranked by the total on the profile's contribution graph ("N contributions in the last year")
// Ranking: public commit contributions inside each window (last ~6 months, last ~12 months),
// taken from GitHub's GraphQL `contributionsCollection`. This needs a token (GITHUB_TOKEN).
//
// Candidate pool: GitHub user search sorted by followers (so "popular" accounts), several pages
// deep, then re-ranked by commits. Results are cached in memory (and by the CDN via headers).

export const MIN_FOLLOWERS = 15;
export const MIN_ACCOUNT_AGE_YEARS = 0; // no account-age requirement
export const LIST_SIZE = 100;
// No contribution bar: anyone with the followers above can make the top 100.
export const MIN_YEAR_COMMITS = 1;
const HALF_LOOKUP_LIMIT = 400; // how many of the yearly leaders also get a 6-month count
// Anti-automation caps per window (the same limits committers.top uses for its Commits tab):
// accounts above them are left off that list.
export const MAX_COMMITS_PER_YEAR = 10000; // same ceiling committers.top uses for contributions
// Accounts that list many places ("Ghana, Nigeria, UK, USA") are not placed anywhere.
export const MAX_COUNTRIES_IN_LOCATION = 2;
// Candidate pool: like committers.top we take the ~1000 most-followed accounts of a place
// and re-rank them by commits (GitHub cannot sort users by commits).
const POOL_TARGET = 4000; // profiles scanned; commit counts are then fetched for the local ones
const BAND_MAX_PAGES = 10; // 10 x 100 = GitHub search's 1000-result ceiling per query
// Follower bands, richest first. GitHub search pages are sequential, so splitting the pool
// into bands lets several bands load at once.
const FOLLOWER_BANDS = ['>=2000', '1000..1999', '500..999', '250..499', '150..249', '100..149', '75..99', '50..74', '40..49', '30..39', '24..29', '20..23', '15..19'];
const COMPUTE_BUDGET_MS = 45_000; // stay inside the serverless time limit and return what we have
// GitHub's GraphQL API answers 502 when one request asks for commit history of too many users,
// so we ask for small pages, retry, and shrink the page on failure.
const PAGE_SIZE = 20;
const MIN_PAGE_SIZE = 8;
const SECONDARY_PAGES = 1;
const TERM_CONCURRENCY = 4; // be gentle with GitHub's secondary rate limits
// Short TLDs that are also ordinary words: skip the e-mail-domain search for these
const EMAIL_SEARCH_SKIP = new Set(['in', 'it', 'us', 'no', 'be', 'my', 'at', 'is', 'do']);
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

type Candidate = {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
  location?: string;
  bio?: string;
  company?: string;
  website?: string;
  /** Set when GitHub's own search matched a local e-mail domain (the e-mail itself needs a token scope we don't ask for). */
  emailMatch?: boolean;
  followers: number;
  createdAt: string;
  half: number;
  year: number;
};

const lastPools = new Map<string, Candidate[]>();
const cache = new Map<string, { at: number; data: LeaderboardResponse }>();
const inflight = new Map<string, Promise<LeaderboardResponse>>();

const QUERY = /* GraphQL */ `
  query Leaderboard($q: String!, $first: Int!, $after: String, $halfFrom: DateTime!, $yearFrom: DateTime!, $to: DateTime!) {
    search(query: $q, type: USER, first: $first, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        ... on User {
          login
          name
          avatarUrl
          url
          location
          bio
          company
          websiteUrl
          createdAt
          followers { totalCount }
          half: contributionsCollection(from: $halfFrom, to: $to) { contributionCalendar { totalContributions } }
          year: contributionsCollection(from: $yearFrom, to: $to) { contributionCalendar { totalContributions } }
        }
      }
    }
  }
`;

// Phase 1 asks for profiles only (cheap, 100 per page); commit counts are fetched afterwards in
// small batches for just the accounts that belong to the country.
const QUERY_LIGHT = /* GraphQL */ `
  query LeaderboardProfiles($q: String!, $first: Int!, $after: String) {
    search(query: $q, type: USER, first: $first, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        ... on User {
          login name avatarUrl url location bio company websiteUrl createdAt
          followers { totalCount }
        }
      }
    }
  }
`;
const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const BATCH = 25;
const CONTRIB_CONCURRENCY = 6;

function dateOnly(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

async function fetchPages(
  searchQuery: string,
  pages: number,
  token: string,
  windows: { halfFrom: string; yearFrom: string; to: string },
  fetchFn: typeof fetch,
  ctl: { deadline: number; stop?: () => boolean } = { deadline: Infinity },
  light = false
): Promise<Candidate[]> {
  const out: Candidate[] = [];
  let after: string | null = null;
  let size = light ? 100 : PAGE_SIZE;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  for (let i = 0; i < pages; i++) {
    if (Date.now() > ctl.deadline || ctl.stop?.()) break;
    let search: any = null;
    let lastError = 'GitHub GraphQL returned no data';

    for (let attempt = 0; attempt < 4 && !search; attempt++) {
      if (attempt > 0 && Date.now() > ctl.deadline) break;
      const res = await fetchFn('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'DropGit-Leaderboards',
        },
        body: JSON.stringify(
          light
            ? { query: QUERY_LIGHT, variables: { q: searchQuery, first: size, after } }
            : { query: QUERY, variables: { q: searchQuery, first: size, after, ...windows } }
        ),
      });

      if (res.status === 401) throw new Error('GITHUB_TOKEN was rejected by GitHub (401). Create a new token and update it.');
      if ([502, 503, 504, 403, 429].includes(res.status)) {
        lastError = `GitHub GraphQL responded with HTTP ${res.status}`;
        size = Math.max(MIN_PAGE_SIZE, Math.floor(size / 2)); // lighter request next time
        await sleep(500 * (attempt + 1));
        continue;
      }
      if (!res.ok) throw new Error(`GitHub GraphQL responded with HTTP ${res.status}`);

      const json: any = await res.json();
      if (json?.data?.search) {
        search = json.data.search;
      } else {
        lastError = json?.errors?.[0]?.message || lastError;
        if (/timeout|resource|something went wrong/i.test(lastError)) {
          size = Math.max(MIN_PAGE_SIZE, Math.floor(size / 2));
          await sleep(500 * (attempt + 1));
          continue;
        }
        throw new Error(lastError);
      }
    }

    if (!search) {
      // Keep what we already have rather than failing the whole board
      if (out.length > 0) break;
      throw new Error(lastError);
    }
    for (const n of search.nodes || []) {
      if (!n || !n.login) continue; // organizations / non-user nodes come back as {}
      out.push({
        login: n.login,
        name: n.name || n.login,
        avatarUrl: n.avatarUrl,
        htmlUrl: n.url,
        location: n.location || undefined,
        bio: n.bio || undefined,
        company: n.company || undefined,
        website: n.websiteUrl || undefined,
        followers: n.followers?.totalCount ?? 0,
        createdAt: n.createdAt,
        half: n.half?.contributionCalendar?.totalContributions ?? 0,
        year: n.year?.contributionCalendar?.totalContributions ?? 0,
      });
    }
    if (!search.pageInfo?.hasNextPage) break;
    after = search.pageInfo.endCursor;
  }
  return out;
}

/** Commit counts for a batch of logins in one aliased GraphQL request. Returns login → commits. */
async function fetchCommitBatch(
  logins: string[],
  from: string,
  to: string,
  token: string,
  fetchFn: typeof fetch,
  deadline: number
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  const run = async (group: string[], depth: number): Promise<void> => {
    if (group.length === 0 || Date.now() > deadline) return;
    const body = `query($from:DateTime!,$to:DateTime!){${group
      .map((l, i) => `u${i}:user(login:"${l}"){contributionsCollection(from:$from,to:$to){contributionCalendar{totalContributions}}}`)
      .join(' ')}}`;
    let res: Response;
    try {
      res = await fetchFn('https://api.github.com/graphql', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'DropGit-Leaderboards' },
        body: JSON.stringify({ query: body, variables: { from, to } }),
      });
    } catch {
      return;
    }
    if (res.status === 401) throw new Error('GITHUB_TOKEN was rejected by GitHub (401). Create a new token and update it.');
    let json: any = null;
    if (res.ok) json = await res.json().catch(() => null);
    if (json?.data) {
      group.forEach((l, i) => {
        const n = json.data[`u${i}`]?.contributionsCollection?.contributionCalendar?.totalContributions;
        if (typeof n === 'number') result.set(l.toLowerCase(), n);
      });
      return;
    }
    // too heavy / transient: split the batch and try again
    if (group.length > 1 && depth < 4) {
      const mid = Math.ceil(group.length / 2);
      await run(group.slice(0, mid), depth + 1);
      await run(group.slice(mid), depth + 1);
    }
  };
  await run(logins, 0);
  return result;
}

async function fetchCommits(
  logins: string[],
  from: string,
  to: string,
  token: string,
  fetchFn: typeof fetch,
  deadline: number
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const safe = logins.filter((l) => LOGIN_RE.test(l));
  const groups: string[][] = [];
  for (let i = 0; i < safe.length; i += BATCH) groups.push(safe.slice(i, i + BATCH));
  let next = 0;
  const worker = async () => {
    while (next < groups.length && Date.now() < deadline) {
      const g = groups[next++];
      const m = await fetchCommitBatch(g, from, to, token, fetchFn, deadline);
      m.forEach((v, k) => out.set(k, v));
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONTRIB_CONCURRENCY, groups.length) }, worker));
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

function hostEndsWithTld(host: string | undefined, tld: string): boolean {
  if (!host) return false;
  return host.toLowerCase().replace(/\.$/, '').endsWith(`.${tld}`);
}

function websiteHost(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname;
  } catch {
    return undefined;
  }
}

/**
 * Is this account based in the country? GitHub has no country field, so we accept any of:
 *  - the profile location names the country, or one of its cities / regions
 *  - the website or public e-mail uses the country's domain (e.g. .gh, .com.gh, .edu.gh)
 *  - the company or bio names the country or one of its main cities
 * Accounts with none of these signals cannot be placed anywhere.
 */
export function belongsToCountry(c: Candidate, country: Country): boolean {
  if (locationMatches(c.location, country)) return true;
  const tld = tldFor(country.code);
  if (hostEndsWithTld(websiteHost(c.website), tld)) return true;
  if (c.emailMatch) return true;
  // bio / company: only the country name and its first few (best-known) terms, to limit false positives
  const strong: Country = { ...country, terms: country.terms.slice(0, 4) };
  return locationMatches(c.company, strong) || locationMatches(c.bio, strong);
}

/** True when the profile location names more than MAX_COUNTRIES_IN_LOCATION countries ("Ghana, Nigeria, UK, USA"). */
export function mentionsTooManyCountries(location: string | undefined): boolean {
  if (!location) return false;
  let n = 0;
  for (const c of COUNTRIES) if (locationMatches(location, c) && ++n > MAX_COUNTRIES_IN_LOCATION) return true;
  return false;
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
    if (!accept(c) || mentionsTooManyCountries(c.location)) continue;
    const prev = unique.get(c.login.toLowerCase());
    unique.set(c.login.toLowerCase(), prev?.emailMatch ? { ...c, emailMatch: true } : c);
  }
  const eligible = [...unique.values()];

  const build = (key: 'half' | 'year'): LeaderboardEntry[] =>
    eligible
      .filter((c) => c.year >= MIN_YEAR_COMMITS && c.year <= MAX_COMMITS_PER_YEAR && c[key] > 0) // must reach the bar; drop automation-like volumes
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

  const ctl = { deadline: Date.now() + COMPUTE_BUDGET_MS } as { deadline: number; stop?: () => boolean };
  const baseNoSort = `type:user created:<${createdBefore}`;
  const bandQuery = (extra: string, band: string) => `${extra} ${baseNoSort} followers:${band} sort:followers-desc`.replace(/\s+/g, ' ').trim();

  type Job = { q: string; pages: number; kind: 'band' | 'term' | 'email' };
  const jobs: Job[] = [];
  if (country) {
    // 1) the ~1000 most-followed accounts whose location names the country (split into follower bands)
    for (const band of FOLLOWER_BANDS) {
      jobs.push({ q: bandQuery(`location:"${country.terms[0]}"`, band), pages: BAND_MAX_PAGES, kind: 'band' });
    }
    // 2) cities / regions of the country (one page each: the most-followed people there)
    for (const term of country.terms.slice(1)) {
      jobs.push({ q: `location:"${term}" ${base}`, pages: SECONDARY_PAGES, kind: 'term' });
    }
    // 3) accounts with no location set can still be found through a local e-mail domain (e.g. ug.edu.gh)
    const tld = tldFor(country.code);
    if (!EMAIL_SEARCH_SKIP.has(tld)) {
      jobs.push({ q: `"${tld}" in:email ${base}`, pages: 2, kind: 'email' });
      jobs.push({ q: `"edu.${tld}" in:email ${base}`, pages: 1, kind: 'email' });
      jobs.push({ q: `"com.${tld}" in:email ${base}`, pages: 1, kind: 'email' });
    }
  } else {
    for (const band of FOLLOWER_BANDS) jobs.push({ q: bandQuery('', band), pages: BAND_MAX_PAGES, kind: 'band' });
  }

  let bandCollected = 0;
  const batches: Candidate[][] = [];
  let next = 0;
  let firstError: Error | undefined;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      if (job.kind === 'band' && bandCollected >= POOL_TARGET) continue; // already have the top 1000
      if (Date.now() > ctl.deadline) return;
      try {
        const got = await fetchPages(job.q, job.pages, token, windows, fetchFn, {
          deadline: ctl.deadline,
          stop: job.kind === 'band' ? () => bandCollected >= POOL_TARGET : undefined,
        }, true);
        if (job.kind === 'email') got.forEach((c) => { c.emailMatch = true; });
        if (job.kind === 'band') bandCollected += got.length;
        batches.push(got);
      } catch (err: any) {
        // Auth problems are fatal; other failures only lose that slice of the pool
        if (/401/.test(String(err?.message))) throw err;
        firstError ??= err;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(TERM_CONCURRENCY, jobs.length) }, worker));
  const pool: Candidate[] = batches.flat();
  if (pool.length === 0 && firstError) throw firstError;

  // Phase 2: commit counts, richest-followed accounts first, only for people who belong here
  const accept = country ? (c: Candidate) => belongsToCountry(c, country) : () => true;
  const seen = new Map<string, Candidate>();
  for (const c of pool) {
    const k = c.login.toLowerCase();
    const prev = seen.get(k);
    seen.set(k, prev?.emailMatch ? { ...c, emailMatch: true } : c);
  }
  const local = [...seen.values()]
    .filter((c) => !/\[bot\]$/i.test(c.login) && c.followers >= MIN_FOLLOWERS && accept(c) && !mentionsTooManyCountries(c.location))
    .sort((a, b) => b.followers - a.followers);
  const yearMap = await fetchCommits(local.map((c) => c.login), windows.yearFrom, windows.to, token, fetchFn, ctl.deadline);
  local.forEach((c) => { c.year = yearMap.get(c.login.toLowerCase()) ?? 0; });
  // Phase 3: the 6-month counts, only for people who already reached the yearly bar
  const qualified = local
    .filter((c) => c.year >= MIN_YEAR_COMMITS && c.year <= MAX_COMMITS_PER_YEAR)
    .sort((a, b) => b.year - a.year)
    .slice(0, HALF_LOOKUP_LIMIT);
  const halfMap = await fetchCommits(qualified.map((c) => c.login), windows.halfFrom, windows.to, token, fetchFn, Date.now() + 15_000);
  qualified.forEach((c) => { c.half = halfMap.get(c.login.toLowerCase()) ?? 0; });

  const ranked = rankCandidates(local, nowMs);
  const diag = {
    profilesScanned: seen.size,
    inCountry: local.length,
    commitCountsLoaded: yearMap.size,
    reachedBar: qualified.length,
    ranOutOfTime: Date.now() > ctl.deadline,
    elapsedMs: Date.now() - (ctl.deadline - COMPUTE_BUDGET_MS),
  };
  lastPools.set(scope, local);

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
    diag,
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

/** Why is (or isn't) this account on the list? Uses the last computed pool for the scope. */
export function checkUser(scopeRaw: string, loginRaw: string) {
  const scope = scopeRaw.trim().toLowerCase() === 'world' ? 'world' : scopeRaw.trim().toUpperCase();
  const pool = lastPools.get(scope);
  if (!pool) return { found: false, reason: 'No list has been built for this scope on this server yet. Open the leaderboard first.' };
  const c = pool.find((x) => x.login.toLowerCase() === loginRaw.trim().toLowerCase().replace(/^@/, ''));
  if (!c) {
    return {
      found: false,
      reason:
        'Not among the accounts scanned. GitHub cannot search users by commits, so each list scans the most-followed accounts of the place (sorted by followers); accounts with few followers, or whose profile has no location/website/bio naming the country, are not reached.',
    };
  }
  return {
    found: true,
    login: c.login,
    location: c.location || null,
    followers: c.followers,
    yearCommits: c.year,
    halfCommits: c.half,
    reason: c.year >= MIN_YEAR_COMMITS ? `${c.year} contributions in the last 12 months.` : 'No contributions in the last 12 months.',
  };
}

// ───────────────────────── "Your rank" ─────────────────────────
// Looks up ONE account directly (so it works even when the account was never scanned for the list),
// works out its country, and places its commit counts against the cached leaderboard.

const RANK_QUERY = /* GraphQL */ `
  query Rank($login: String!, $halfFrom: DateTime!, $yearFrom: DateTime!, $to: DateTime!) {
    user(login: $login) {
      login name avatarUrl url location bio company websiteUrl createdAt
      followers { totalCount }
      half: contributionsCollection(from: $halfFrom, to: $to) { contributionCalendar { totalContributions } }
      year: contributionsCollection(from: $yearFrom, to: $to) { contributionCalendar { totalContributions } }
    }
  }
`;

export function peekLeaderboard(scope: string): LeaderboardResponse | undefined {
  const hit = cache.get(scope.trim().toLowerCase() === 'world' ? 'world' : scope.trim().toUpperCase());
  return hit && Date.now() - hit.at < CACHE_TTL_MS ? hit.data : undefined;
}

function placeIn(list: LeaderboardEntry[] | undefined, commits: number, eligible: boolean) {
  if (!list) return { available: false as const };
  const ahead = list.filter((e) => e.commits > commits).length;
  const full = list.length >= LIST_SIZE;
  const last = list[list.length - 1];
  const insideList = eligible && (!full || commits >= (last?.commits ?? 0));
  const above = ahead > 0 ? list[ahead - 1] : undefined; // the person just above you
  return {
    available: true as const,
    listSize: list.length,
    rank: insideList ? ahead + 1 : null,
    commitsToNext: above ? Math.max(1, above.commits - commits + 1) : 0,
    nextLogin: above?.login ?? null,
    nextRank: above ? above.rank : null,
    commitsToEnter: !insideList && full && last ? Math.max(1, last.commits - commits + 1) : 0,
    leaderCommits: list[0]?.commits ?? 0,
  };
}

export async function getUserRank(
  loginRaw: string,
  scopeRaw: string | undefined,
  opts: { token?: string; fetchFn?: typeof fetch; now?: number } = {}
) {
  const login = loginRaw.trim().replace(/^@/, '');
  if (!LOGIN_RE.test(login)) return { success: false as const, code: 'BAD_REQUEST', error: 'Enter a valid GitHub username.' };
  if (!opts.token) return { success: false as const, code: 'NO_TOKEN', error: 'The server has no GITHUB_TOKEN configured.' };
  const fetchFn = opts.fetchFn ?? fetch;
  const nowMs = opts.now ?? Date.now();
  const windows = {
    halfFrom: new Date(nowMs - 182 * DAY_MS).toISOString(),
    yearFrom: new Date(nowMs - 364 * DAY_MS).toISOString(),
    to: new Date(nowMs).toISOString(),
  };

  const res = await fetchFn('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${opts.token}`, 'Content-Type': 'application/json', 'User-Agent': 'DropGit-Leaderboards' },
    body: JSON.stringify({ query: RANK_QUERY, variables: { login, ...windows } }),
  });
  if (res.status === 401) return { success: false as const, code: 'UPSTREAM', error: 'GITHUB_TOKEN was rejected by GitHub (401).' };
  if (!res.ok) return { success: false as const, code: 'UPSTREAM', error: `GitHub responded with HTTP ${res.status}` };
  const json: any = await res.json();
  const u = json?.data?.user;
  if (!u) {
    const notFound = (json?.errors || []).some((e: any) => e?.type === 'NOT_FOUND');
    return { success: false as const, code: notFound ? 'NOT_FOUND' : 'UPSTREAM', error: notFound ? `No GitHub user "${login}".` : json?.errors?.[0]?.message || 'GitHub returned no data.' };
  }

  const cand: Candidate = {
    login: u.login, name: u.name || u.login, avatarUrl: u.avatarUrl, htmlUrl: u.url,
    location: u.location || undefined, bio: u.bio || undefined, company: u.company || undefined, website: u.websiteUrl || undefined,
    followers: u.followers?.totalCount ?? 0, createdAt: u.createdAt,
    half: u.half?.contributionCalendar?.totalContributions ?? 0, year: u.year?.contributionCalendar?.totalContributions ?? 0,
  };

  // Country: the one the visitor picked, otherwise detected from the profile
  const picked = scopeRaw && scopeRaw !== 'auto' && scopeRaw.toLowerCase() !== 'world' ? findCountry(scopeRaw.toUpperCase()) : undefined;
  const country = picked ?? COUNTRIES.find((c) => belongsToCountry(cand, c));
  const eligible = cand.followers >= MIN_FOLLOWERS && cand.year >= MIN_YEAR_COMMITS && cand.year <= MAX_COMMITS_PER_YEAR;

  // Placement against the lists is done in the browser from the (cached) leaderboard responses:
  // building a country list can take most of a minute, which must not hold this quick lookup back.
  const mk = (key: 'year' | 'half') => ({ commits: cand[key] });

  return {
    success: true as const,
    user: { login: cand.login, name: cand.name, avatarUrl: cand.avatarUrl, htmlUrl: cand.htmlUrl, location: cand.location ?? null, followers: cand.followers },
    country: country ? { code: country.code, name: country.name, detected: !picked } : null,
    minFollowers: MIN_FOLLOWERS,
    maxCommits: MAX_COMMITS_PER_YEAR,
    eligible,
    reason: eligible
      ? null
      : cand.year > MAX_COMMITS_PER_YEAR
        ? 'Your contribution volume looks automated (over 10,000 a year), so it is left out of the lists.'
        : cand.followers < MIN_FOLLOWERS
          ? `You need ${MIN_FOLLOWERS - cand.followers} more followers to be listed.`
          : 'You need at least one contribution in the last 12 months to be listed.',
    year: mk('year'),
    half: mk('half'),
    generatedAt: new Date(nowMs).toISOString(),
  };
}
