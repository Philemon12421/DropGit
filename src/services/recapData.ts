import type { RecapDay, RecapRawData, RecapRepo } from '../types/index.ts';

// Environment-agnostic data collection for the Year Recap.
//  - On the API server we can scrape github.com's public contribution calendar (no CORS there) and
//    use GITHUB_TOKEN for higher REST/search limits.
//  - In the browser we fall back to a CORS-enabled public heatmap API + GitHub's REST API.

export interface RecapFetchOptions {
  fetchFn?: typeof fetch;
  token?: string;
  serverSide?: boolean;
}

const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : undefined;
}

/** Parses the HTML fragment served at github.com/users/:login/contributions. */
export function parseContributionsHtml(html: string): RecapDay[] {
  const days = new Map<string, number>();
  const idToDate = new Map<string, string>();

  const cellRe = /<(?:td|rect)\b[^>]*\bdata-date="\d{4}-\d{2}-\d{2}"[^>]*>/g;
  let m: RegExpExecArray | null;
  while ((m = cellRe.exec(html))) {
    const tag = m[0];
    const date = attr(tag, 'data-date');
    if (!date) continue;
    days.set(date, 0);
    const id = attr(tag, 'id');
    if (id) idToDate.set(id, date);
    // Older markup carries the count inline.
    const inline = attr(tag, 'data-count');
    if (inline !== undefined && /^\d+$/.test(inline)) days.set(date, parseInt(inline, 10));
  }

  // Current markup: <tool-tip for="contribution-day-component-0-1">12 contributions on May 3rd.</tool-tip>
  const tipRe = /<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>\s*([^<]*?)\s*<\/tool-tip>/g;
  while ((m = tipRe.exec(html))) {
    const date = idToDate.get(m[1]);
    if (!date) continue;
    const c = /^(No|[\d,]+)\s+contributions?/i.exec(m[2]);
    if (!c) continue;
    days.set(date, /^no$/i.test(c[1]) ? 0 : parseInt(c[1].replace(/,/g, ''), 10));
  }

  return [...days.entries()]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

async function fetchCalendarFromGitHub(
  login: string,
  year: number,
  fetchFn: typeof fetch
): Promise<RecapDay[]> {
  const res = await fetchFn(
    `https://github.com/users/${encodeURIComponent(login)}/contributions?from=${year}-01-01&to=${year}-12-31`,
    { headers: { 'User-Agent': 'DropGit-Recap', Accept: 'text/html' } }
  );
  if (!res.ok) return [];
  const days = parseContributionsHtml(await res.text());
  return days.filter((d) => d.date.startsWith(`${year}-`));
}

async function fetchCalendarFromHeatmapApi(
  login: string,
  year: number,
  fetchFn: typeof fetch
): Promise<RecapDay[]> {
  const res = await fetchFn(
    `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(login)}?y=${year}`
  );
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data?.contributions)) return [];
  return data.contributions
    .filter((d: any) => typeof d?.date === 'string' && d.date.startsWith(`${year}-`))
    .map((d: any) => ({ date: d.date, count: Number(d.count) || 0 }))
    .sort((a: RecapDay, b: RecapDay) => a.date.localeCompare(b.date));
}

export async function fetchRecapRawData(
  usernameRaw: string,
  year: number,
  opts: RecapFetchOptions = {}
): Promise<RecapRawData> {
  const fetchFn = opts.fetchFn ?? fetch;
  const login = usernameRaw.trim().replace(/^@/, '');
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'DropGit-Recap',
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const empty: RecapRawData = { success: false, year, days: [], daysSource: 'none', repos: [] };

  const userRes = await fetchFn(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers });
  if (userRes.status === 404) return { ...empty, error: `No GitHub user named @${login}.` };
  if (!userRes.ok) {
    const limited = userRes.status === 403 || userRes.status === 429;
    return {
      ...empty,
      error: limited
        ? 'GitHub API rate limit reached. Please try again in a few minutes.'
        : `GitHub responded with HTTP ${userRes.status}.`,
    };
  }
  const u = await userRes.json();
  if (u.type === 'Organization') {
    return { ...empty, error: `@${login} is an organization. Year Recap works for personal accounts.` };
  }

  const range = `${year}-01-01..${year}-12-31`;
  const count = async (url: string): Promise<number | undefined> => {
    try {
      const r = await fetchFn(url, { headers });
      if (!r.ok) return undefined;
      const j = await r.json();
      return typeof j.total_count === 'number' ? j.total_count : undefined;
    } catch {
      return undefined;
    }
  };

  const q = encodeURIComponent;
  const [calendar, reposRes, prsOpened, prsMerged, commits] = await Promise.all([
    (async () => {
      if (opts.serverSide) {
        try {
          const fromGitHub = await fetchCalendarFromGitHub(login, year, fetchFn);
          if (fromGitHub.length > 0) return { days: fromGitHub, source: 'github' as const };
        } catch {
          /* fall through */
        }
      }
      try {
        const fromApi = await fetchCalendarFromHeatmapApi(login, year, fetchFn);
        if (fromApi.length > 0) return { days: fromApi, source: 'heatmap-api' as const };
      } catch {
        /* fall through */
      }
      return { days: [] as RecapDay[], source: 'none' as const };
    })(),
    fetchFn(
      `https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed&type=owner`,
      { headers }
    ).catch(() => null),
    count(`https://api.github.com/search/issues?q=${q(`author:${login} type:pr created:${range}`)}&per_page=1`),
    count(`https://api.github.com/search/issues?q=${q(`author:${login} type:pr is:merged created:${range}`)}&per_page=1`),
    count(`https://api.github.com/search/commits?q=${q(`author:${login} author-date:${range}`)}&per_page=1`),
  ]);

  let repos: RecapRepo[] = [];
  if (reposRes && reposRes.ok) {
    const list = await reposRes.json();
    if (Array.isArray(list)) {
      repos = list.map((r: any) => ({
        name: r.name,
        htmlUrl: r.html_url,
        description: r.description || undefined,
        stars: r.stargazers_count || 0,
        forks: r.forks_count || 0,
        language: r.language || undefined,
        createdAt: r.created_at,
        pushedAt: r.pushed_at || undefined,
        isFork: Boolean(r.fork),
      }));
    }
  }

  // `language` is only each repo's largest language. Fetch the full breakdown for the repos touched
  // this year, newest first. The cap protects the API quota, which is small without a token.
  const inYear = (iso?: string) => !!iso && iso.startsWith(`${year}-`);
  await Promise.all(
    repos
      .filter((r) => !r.isFork && (inYear(r.pushedAt) || inYear(r.createdAt)))
      .slice(0, opts.token ? 40 : 10)
      .map(async (r) => {
        try {
          const res = await fetchFn(
            `https://api.github.com/repos/${encodeURIComponent(login)}/${encodeURIComponent(r.name)}/languages`,
            { headers }
          );
          if (res.ok) r.languages = await res.json();
        } catch {
          /* keep the primary language */
        }
      })
  );

  return {
    success: true,
    year,
    profile: {
      login: u.login,
      name: u.name || u.login,
      avatarUrl: u.avatar_url,
      htmlUrl: u.html_url,
      bio: u.bio || undefined,
      followers: u.followers || 0,
      following: u.following || 0,
      publicRepos: u.public_repos || 0,
      createdAt: u.created_at,
    },
    days: calendar.days,
    daysSource: calendar.source,
    repos,
    prsOpened,
    prsMerged,
    commits,
  };
}

export { MONTHS_LONG };
