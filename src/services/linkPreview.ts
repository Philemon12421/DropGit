import type { LinkPreviewData, LinkPreviewResponse } from '../types/index.ts';

export function normalizeUrlInput(input: string): string {
  const t = input.trim();
  if (!t) return '';
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Public, CORS-enabled metadata API used when our own /api/link-preview is unreachable. */
async function fromMicrolink(url: string): Promise<LinkPreviewData | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const j = await res.json();
    if (j?.status !== 'success' || !j.data) return null;
    const d = j.data;
    const finalUrl: string = d.url || url;
    return {
      url,
      finalUrl,
      host: hostOf(finalUrl),
      title: d.title || hostOf(finalUrl),
      description: d.description || undefined,
      image: d.image?.url || undefined,
      siteName: d.publisher || undefined,
      favicon: d.logo?.url || undefined,
      status: 200,
      embeddable: true, // unknown here; the frame itself will show if the site blocks it
      source: 'microlink',
    };
  } catch {
    return null;
  }
}

function basic(url: string): LinkPreviewData {
  return {
    url,
    finalUrl: url,
    host: hostOf(url),
    title: hostOf(url),
    status: 0,
    embeddable: true,
    source: 'basic',
  };
}

/**
 * 1) our API (full metadata + embeddability check)
 * 2) public metadata API
 * 3) a minimal card built from the URL, so the live frame still works
 * Only genuinely invalid/blocked URLs surface as errors.
 */
export async function fetchLinkPreview(input: string): Promise<LinkPreviewResponse> {
  const url = normalizeUrlInput(input);
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('bad protocol');
  } catch {
    return { success: false, error: 'That does not look like a valid link.' };
  }

  try {
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
    const data = (await res.json().catch(() => null)) as LinkPreviewResponse | null;
    if (data && data.success && data.data) return { success: true, data: { ...data.data, source: 'server' } };
    // Invalid / blocked address: a real answer, don't paper over it
    if (data && typeof data.success === 'boolean' && res.status === 400) return data;
  } catch {
    // API unreachable → fall through
  }

  const ml = await fromMicrolink(url);
  if (ml) return { success: true, data: ml };
  return { success: true, data: basic(url) };
}
