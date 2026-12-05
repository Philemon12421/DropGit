import type { RecapRawData } from '../types/index.ts';
import { fetchRecapRawData } from './recapData.ts';

/** Backend first (can scrape the calendar + use a token), then direct browser fallback. */
export async function loadRecapData(username: string, year: number): Promise<RecapRawData> {
  try {
    const res = await fetch(`/api/recap-data?username=${encodeURIComponent(username)}&year=${year}`);
    if (res.ok) {
      const data = (await res.json()) as RecapRawData;
      if (data && typeof data.success === 'boolean') return data;
    }
  } catch {
    // backend unavailable
  }
  try {
    return await fetchRecapRawData(username, year, { serverSide: false });
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Could not reach GitHub. Please check your connection.',
      year,
      days: [],
      daysSource: 'none',
      repos: [],
    };
  }
}
