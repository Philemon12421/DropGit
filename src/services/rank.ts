import type { RankResponse } from '../types/index.ts';

const DOWN = 'Rank lookup is temporarily unavailable. Please try again shortly.';

/** "Your rank": places one account against the leaderboards. scope = country code, 'auto' or 'world'. */
export async function fetchRank(user: string, scope = 'auto'): Promise<RankResponse> {
  try {
    const res = await fetch(`/api/leaderboard?rank=${encodeURIComponent(user)}&scope=${encodeURIComponent(scope)}`);
    const data = (await res.json().catch(() => null)) as RankResponse | null;
    if (data && data.success) return data;
    if (data && data.success === false) {
      // Messages meant for the person (bad name / unknown user) pass through; anything technical is hidden.
      if (data.code === 'BAD_REQUEST' || data.code === 'NOT_FOUND') return data;
      console.warn('[DropGit] rank error:', data.code, data.error);
      return { success: false, error: /unknown country/i.test(data.error || '') || data.code === 'NO_TOKEN' ? DOWN : 'GitHub is busy right now. Please try again in a minute.' };
    }
    console.warn('[DropGit] rank request returned HTTP', res.status);
    return { success: false, error: res.status === 504 || res.status === 502 ? 'That took too long. Please try again.' : DOWN };
  } catch (err) {
    console.warn('[DropGit] rank request failed', err);
    return { success: false, error: 'Could not reach the server. Check your connection and try again.' };
  }
}
