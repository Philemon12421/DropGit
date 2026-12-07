import type { LeaderboardResponse } from '../types/index.ts';

const memo = new Map<string, Promise<LeaderboardResponse>>();

export function fetchLeaderboard(scope: string): Promise<LeaderboardResponse> {
  const key = scope.toLowerCase();
  const hit = memo.get(key);
  if (hit) return hit;

  const p = (async (): Promise<LeaderboardResponse> => {
    try {
      const res = await fetch(`/api/leaderboard?scope=${encodeURIComponent(scope)}`);
      const data = (await res.json().catch(() => null)) as LeaderboardResponse | null;
      if (data && typeof data.success === 'boolean') return data;
      if (res.status === 404) {
        return {
          success: false,
          code: 'UPSTREAM',
          error:
            'The leaderboard API route was not found on this server. Make sure server/routes/api.ts, server/services/leaderboard.ts and src/data/countries.ts are the updated versions, then restart the dev server or redeploy. You can test it by opening /api/leaderboard?scope=GH in your browser: it should show JSON (or a message about GITHUB_TOKEN), not a 404. On Vercel, each route also needs its own file in the api/ folder.',
        };
      }
      if (res.status === 504 || res.status === 502) {
        return {
          success: false,
          code: 'UPSTREAM',
          error:
            'Building this list took longer than the server allows (first load only). Wait a few seconds and try again. If it keeps happening, make sure vercel.json sets maxDuration to 60 for the api/ functions and redeploy.',
        };
      }
      return { success: false, code: 'UPSTREAM', error: `Leaderboard service returned HTTP ${res.status}.` };
    } catch {
      return { success: false, code: 'UPSTREAM', error: 'Could not reach the leaderboard service. Check your connection and try again.' };
    }
  })();

  memo.set(key, p);
  // Do not cache failures in the browser
  p.then((r) => { if (!r.success) memo.delete(key); });
  return p;
}
