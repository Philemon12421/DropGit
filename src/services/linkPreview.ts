import type { LinkPreviewResponse } from '../types/index.ts';

export function normalizeUrlInput(input: string): string {
  const t = input.trim();
  if (!t) return '';
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export async function fetchLinkPreview(input: string): Promise<LinkPreviewResponse> {
  const url = normalizeUrlInput(input);
  try {
    new URL(url);
  } catch {
    return { success: false, error: 'That does not look like a valid link.' };
  }
  try {
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
    const data = (await res.json().catch(() => null)) as LinkPreviewResponse | null;
    if (data && typeof data.success === 'boolean') return data;
    return { success: false, error: `Preview service returned HTTP ${res.status}.` };
  } catch {
    return { success: false, error: 'Could not reach the preview service.' };
  }
}
