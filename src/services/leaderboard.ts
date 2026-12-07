import type { LeaderboardResponse } from '../types/index.ts';

// Visitors only ever see friendly messages; technical details go to the console.
const BUSY = 'This list is still being prepared. Please try again in a minute.';
const DOWN = 'The leaderboards are temporarily unavailable. Please try again shortly.';

const memo = new Map<string, Promise<LeaderboardResponse>>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function friendly(data: LeaderboardResponse): LeaderboardResponse {
  if (data.success) return data;
  console.warn('[DropGit] leaderboard error:', data.code, data.error);
  if (data.code === 'BAD_REQUEST') return { success: false, code: 'BAD_REQUEST', error: 'That country could not be found.' };
  return { success: false, code: 'UPSTREAM', error: data.code === 'NO_TOKEN' ? DOWN : BUSY };
}

async function load(scope: string): Promise<LeaderboardResponse> {
  // The first build of a list can outlast one request: retry a couple of times before giving up.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`/api/leaderboard?scope=${encodeURIComponent(scope)}`);
      const data = (await res.json().catch(() => null)) as LeaderboardResponse | null;
      if (data && typeof data.success === 'boolean') {
        if (data.success || data.code !== 'UPSTREAM' || attempt === 2) return friendly(data);
      } else if (res.status === 404) {
        console.warn('[DropGit] /api/leaderboard not found (missing function file or old server code)');
        return { success: false, code: 'UPSTREAM', error: DOWN };
      } else if (res.status !== 502 && res.status !== 504) {
        console.warn('[DropGit] /api/leaderboard returned HTTP', res.status);
        return { success: false, code: 'UPSTREAM', error: DOWN };
      } else if (attempt === 2) {
        console.warn('[DropGit] /api/leaderboard timed out', res.status);
        return { success: false, code: 'UPSTREAM', error: BUSY };
      }
    } catch (err) {
      console.warn('[DropGit] leaderboard request failed', err);
      return { success: false, code: 'UPSTREAM', error: 'Could not reach the leaderboards. Check your connection and try again.' };
    }
    await sleep(3500);
  }
  return { success: false, code: 'UPSTREAM', error: BUSY };
}

export function fetchLeaderboard(scope: string): Promise<LeaderboardResponse> {
  const key = scope.toLowerCase();
  const hit = memo.get(key);
  if (hit) return hit;
  const p = load(scope);
  memo.set(key, p);
  // Do not cache failures in the browser
  p.then((r) => { if (!r.success) memo.delete(key); });
  return p;
}
