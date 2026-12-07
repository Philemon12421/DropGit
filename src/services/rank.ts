import type { RankResponse } from '../types/index.ts';

/** "Your rank": places one account against the leaderboards. scope = country code, 'auto' or 'world'. */
export async function fetchRank(user: string, scope = 'auto'): Promise<RankResponse> {
  try {
    const res = await fetch(`/api/leaderboard?rank=${encodeURIComponent(user)}&scope=${encodeURIComponent(scope)}`);
    const data = (await res.json().catch(() => null)) as RankResponse | null;
    // An older server/routes/api.ts treats ?scope=auto as a country and answers "Unknown country"
    if (data && data.success === false && /unknown country/i.test(data.error || '')) {
      return {
        success: false,
        error:
          'Your server is still running the old server/routes/api.ts (it does not know the rank feature yet). Replace server/routes/api.ts with the latest version and redeploy.',
      };
    }
    if (data && typeof data.success === 'boolean') return data;
    if (res.status === 404) {
      return {
        success: false,
        error:
          'The rank service was not found on this server. Replace server/routes/api.ts and server/services/leaderboard.ts with the latest versions and redeploy. Then /api/leaderboard?rank=YOURNAME should show JSON.',
      };
    }
    return { success: false, error: `Rank service returned HTTP ${res.status}.` };
  } catch {
    return { success: false, error: 'Could not reach the rank service. Check your connection and try again.' };
  }
}
