import dns from 'dns/promises';
import net from 'net';
import { validateUrl, isPrivateIP } from '../utils/ssrf.ts';
import type { LinkPreviewData } from '../../src/types/index.ts';

const MAX_BYTES = 600 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 8000;

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIP(host)) throw new Error('Access to private network addresses is blocked');
    return;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length) throw new Error('Could not resolve host');
  for (const r of records) {
    if (isPrivateIP(r.address)) throw new Error('Host resolves to a private network address');
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

function tagAttr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? m[1] ?? m[2] ?? m[3] : undefined;
}

export function parseHtmlMetadata(html: string, baseUrl: string) {
  const head = html.slice(0, MAX_BYTES);
  const meta = new Map<string, string>();
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (tagAttr(m[0], 'property') || tagAttr(m[0], 'name') || '').toLowerCase();
    const content = tagAttr(m[0], 'content');
    if (key && content !== undefined && !meta.has(key)) meta.set(key, decodeEntities(content));
  }

  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  const title = meta.get('og:title') || meta.get('twitter:title') || (titleTag ? decodeEntities(titleTag[1]) : '');

  let favicon: string | undefined;
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const rel = (tagAttr(m[0], 'rel') || '').toLowerCase();
    if (/(^|\s)(icon|shortcut icon|apple-touch-icon)(\s|$)/.test(rel)) {
      const href = tagAttr(m[0], 'href');
      if (href) {
        favicon = href;
        if (!rel.includes('apple')) break;
      }
    }
  }

  const abs = (u?: string) => {
    if (!u) return undefined;
    try {
      const r = new URL(u, baseUrl);
      return r.protocol === 'http:' || r.protocol === 'https:' ? r.toString() : undefined;
    } catch {
      return undefined;
    }
  };

  return {
    title,
    description: meta.get('og:description') || meta.get('twitter:description') || meta.get('description'),
    image: abs(meta.get('og:image') || meta.get('twitter:image') || meta.get('twitter:image:src')),
    siteName: meta.get('og:site_name'),
    themeColor: meta.get('theme-color'),
    favicon: abs(favicon) || abs('/favicon.ico'),
  };
}

export function embedPolicy(headers: Headers): { embeddable: boolean; reason?: string } {
  const xfo = headers.get('x-frame-options');
  if (xfo && /deny|sameorigin/i.test(xfo)) {
    return { embeddable: false, reason: 'This site sends X-Frame-Options and refuses to be embedded.' };
  }
  const csp = headers.get('content-security-policy');
  if (csp) {
    const fa = /frame-ancestors\s+([^;]+)/i.exec(csp);
    if (fa && !/(^|\s)\*(\s|$)/.test(fa[1].trim())) {
      return { embeddable: false, reason: "This site's Content-Security-Policy refuses to be embedded." };
    }
  }
  return { embeddable: true };
}

export async function buildLinkPreview(
  rawUrl: string
): Promise<{ ok: true; data: LinkPreviewData } | { ok: false; error: string; status?: number }> {
  let validation = validateUrl(rawUrl);
  if (!validation.valid || !validation.url) return { ok: false, error: validation.error || 'Invalid URL', status: 400 };

  let current = validation.url;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicHost(current.hostname);
      res = await fetch(current.toString(), {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DropGitLinkPreview/1.0; +https://dropgit.vercel.app)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        if (hop === MAX_REDIRECTS) return { ok: false, error: 'Too many redirects', status: 400 };
        const next = new URL(res.headers.get('location')!, current);
        validation = validateUrl(next.toString());
        if (!validation.valid || !validation.url) return { ok: false, error: validation.error || 'Blocked redirect', status: 400 };
        current = validation.url;
        continue;
      }
      break;
    }
    if (!res) return { ok: false, error: 'No response', status: 502 };

    const type = res.headers.get('content-type') || '';
    const policy = embedPolicy(res.headers);
    let html = '';
    if (/text\/html|application\/xhtml/i.test(type) || !type) {
      const reader = res.body?.getReader();
      if (reader) {
        const chunks: Uint8Array[] = [];
        let received = 0;
        while (received < MAX_BYTES) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          chunks.push(value);
          received += value.length;
        }
        reader.cancel().catch(() => {});
        html = Buffer.concat(chunks).toString('utf8');
      }
    }

    const meta = parseHtmlMetadata(html, current.toString());
    return {
      ok: true,
      data: {
        url: rawUrl,
        finalUrl: current.toString(),
        host: current.hostname.replace(/^www\./, ''),
        title: meta.title || current.hostname,
        description: meta.description,
        image: meta.image,
        siteName: meta.siteName,
        favicon: meta.favicon,
        themeColor: meta.themeColor,
        status: res.status,
        embeddable: policy.embeddable,
        embedBlockedReason: policy.reason,
      },
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') return { ok: false, error: 'The site took too long to respond', status: 504 };
    return { ok: false, error: err?.message || 'Could not fetch that link', status: 502 };
  } finally {
    clearTimeout(timer);
  }
}
