import type { NearbyUser } from '../types/index.ts';

// Environment-agnostic: used by the API server (with a token) and by the browser fallback.

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

async function searchLogins(
  query: string,
  perPage: number,
  fetchFn: typeof fetch,
  headers: Record<string, string>
): Promise<NearbyUser[]> {
  const url = `https://api.github.com/search/users?q=${encodeURIComponent(`${query} in:login type:user`)}&per_page=${perPage}`;
  const res = await fetchFn(url, { headers });
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data?.items)) return [];
  return data.items.map((item: any) => ({
    login: item.login,
    id: item.id,
    avatarUrl: item.avatar_url,
    htmlUrl: item.html_url,
    type: item.type || 'User',
  }));
}

/**
 * Finds up to `limit` accounts whose usernames are closest to `username`.
 * Starts with the full handle; if GitHub returns fewer than `limit` matches the search is
 * progressively widened by trimming trailing characters (min 3 chars) until the list is full.
 * Results are ranked by edit distance, then by shared prefix, then alphabetically.
 */
export async function findNearbyUsers(
  username: string,
  limit = 20,
  fetchFn: typeof fetch = fetch,
  headers: Record<string, string> = { Accept: 'application/vnd.github.v3+json' }
): Promise<NearbyUser[]> {
  const target = username.trim().replace(/^@/, '').toLowerCase();
  if (target.length < 2) return [];

  const seen = new Map<string, NearbyUser>();
  const add = (list: NearbyUser[]) => {
    for (const u of list) {
      if (u.login.toLowerCase() !== target && !seen.has(u.login.toLowerCase())) {
        seen.set(u.login.toLowerCase(), u);
      }
    }
  };

  try {
    add(await searchLogins(target, 40, fetchFn, headers));

    let prefixLen = target.length - 1;
    let attempts = 0;
    while (seen.size < limit && prefixLen >= 3 && attempts < 3) {
      add(await searchLogins(target.slice(0, prefixLen), 40, fetchFn, headers));
      prefixLen -= Math.max(1, Math.ceil(target.length / 4));
      attempts++;
    }
  } catch {
    // return whatever we managed to collect
  }

  const commonPrefix = (login: string) => {
    let i = 0;
    const l = login.toLowerCase();
    while (i < l.length && i < target.length && l[i] === target[i]) i++;
    return i;
  };

  return [...seen.values()]
    .sort((a, b) => {
      const da = editDistance(a.login.toLowerCase(), target);
      const db = editDistance(b.login.toLowerCase(), target);
      if (da !== db) return da - db;
      const pa = commonPrefix(a.login);
      const pb = commonPrefix(b.login);
      if (pa !== pb) return pb - pa;
      return a.login.localeCompare(b.login);
    })
    .slice(0, limit);
}

export async function fetchNearbyUsers(username: string, limit = 20): Promise<NearbyUser[]> {
  try {
    const res = await fetch(`/api/nearby-users?username=${encodeURIComponent(username)}&limit=${limit}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.success && Array.isArray(data.users)) return data.users;
    }
  } catch {
    // backend unavailable → direct client fallback
  }
  return findNearbyUsers(username, limit);
}
