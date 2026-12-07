import { AnalysisResult, AnalyzedRepoInfo, DirectFileInfo } from '../types/index.ts';
import { analyzeUrlClientSide } from './clientAnalyzer.ts';
import { getGitHubToken, githubAuthHeaders } from './githubToken.ts';

function isGitHubUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === 'github.com' || h === 'www.github.com' || h === 'raw.githubusercontent.com';
  } catch {
    return false;
  }
}

export async function analyzeUrl(url: string): Promise<AnalysisResult> {
  // With the visitor's own token we talk to GitHub straight from the browser:
  // the token must never pass through our server.
  if (getGitHubToken() && isGitHubUrl(url)) {
    return await analyzeUrlClientSide(url);
  }
  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
    });

    if (res.status === 404 || !res.ok) {
      console.warn(`[DropGit] Backend /api/analyze returned HTTP ${res.status}. Switching to direct browser analyzer.`);
      return await analyzeUrlClientSide(url);
    }

    const json = await res.json();
    return json;
  } catch (err: any) {
    console.warn('[DropGit] Network error connecting to backend /api/analyze. Falling back to browser analyzer:', err);
    return await analyzeUrlClientSide(url);
  }
}

export interface FilePreviewResponse {
  success: boolean;
  isText?: boolean;
  isImage?: boolean;
  isBinary?: boolean;
  content?: string;
  url?: string;
  size?: number;
  contentType?: string;
  truncated?: boolean;
  error?: string;
}

/** Private files: read through GitHub's contents API with the visitor's token (browser → GitHub only). */
async function fetchPrivatePreview(url: string, token: string): Promise<FilePreviewResponse | null> {
  const m = url.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/);
  if (!m) return null;
  const [, owner, repo, ref, path] = m;
  try {
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(ref)}`,
      { headers: { Accept: 'application/vnd.github.raw+json', ...githubAuthHeaders(token) } }
    );
    if (!res.ok) return null;
    if (/\.(png|jpe?g|gif|svg|webp|ico|bmp)$/i.test(path)) {
      return { success: true, isImage: true, url: URL.createObjectURL(await res.blob()) };
    }
    const text = await res.text();
    return { success: true, isText: true, content: text, size: text.length };
  } catch {
    return null;
  }
}

export async function fetchFilePreview(url: string): Promise<FilePreviewResponse> {
  const token = getGitHubToken();
  if (token) {
    const priv = await fetchPrivatePreview(url, token);
    if (priv) return priv;
  }
  try {
    const res = await fetch(`/api/file-preview?url=${encodeURIComponent(url)}`);
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Continue to client-side direct fallback below
  }

  // Fallback: Direct browser fetch for CORS-friendly hosts like raw.githubusercontent.com
  try {
    const isImage = /\.(png|jpe?g|gif|svg|webp|ico|bmp)$/i.test(url);
    if (isImage) {
      return {
        success: true,
        isImage: true,
        url,
      };
    }

    const directRes = await fetch(url);
    if (directRes.ok) {
      const text = await directRes.text();
      return {
        success: true,
        isText: true,
        content: text,
        size: text.length,
      };
    }
  } catch (directErr: any) {
    return {
      success: false,
      error: directErr.message || 'Failed to load file preview',
    };
  }

  return {
    success: false,
    error: 'Failed to load file preview',
  };
}

export async function checkRateLimit(): Promise<{ success: boolean; rate?: { limit: number; remaining: number; reset: number }; hasToken?: boolean }> {
  try {
    const res = await fetch('/api/rate-limit');
    return await res.json();
  } catch {
    return { success: false };
  }
}

export function triggerBrowserDownload(blobUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
