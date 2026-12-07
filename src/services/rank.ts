import type { RankResponse } from '../types/index.ts';

/** "Your rank": places one account against the leaderboards. scope = country code, 'auto' or 'world'. */
export async function fetchRank(user: string, scope = 'auto'): Promise<RankResponse> {
  try {
    const res = await fetch(`/api/rank?user=${encodeURIComponent(user)}&scope=${encodeURIComponent(scope)}`);
    const data = (await res.json().catch(() => null)) as RankResponse | null;
    if (data && typeof data.success === 'boolean') return data;
    if (res.status === 404) {
      return {
        success: false,
        error:
          'The rank API route was not found. Add server/routes/api.ts, server/services/leaderboard.ts and api/rank.ts from the latest update, then redeploy.',
      };
    }
    return { success: false, error: `Rank service returned HTTP ${res.status}.` };
  } catch {
    return { success: false, error: 'Could not reach the rank service. Check your connection and try again.' };
  }
}
