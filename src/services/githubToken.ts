// The visitor's own GitHub token, used ONLY in their browser to reach private repositories.
// It is sent straight to api.github.com and never to DropGit's servers.

const KEY = 'dropgit_gh_token';
export const TOKEN_EVENT = 'dropgit:token-changed';

export function getGitHubToken(): string | null {
  try {
    return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

export function saveGitHubToken(token: string, remember: boolean) {
  clearGitHubToken(false);
  try {
    (remember ? localStorage : sessionStorage).setItem(KEY, token.trim());
  } catch {
    /* storage unavailable: token is simply not kept */
  }
  window.dispatchEvent(new Event(TOKEN_EVENT));
}

export function clearGitHubToken(notify = true) {
  try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch { /* ignore */ }
  if (notify) window.dispatchEvent(new Event(TOKEN_EVENT));
}

export function isTokenRemembered(): boolean {
  try { return !!localStorage.getItem(KEY); } catch { return false; }
}

export function githubAuthHeaders(token = getGitHubToken()): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export type TokenCheck =
  | { ok: true; login: string; scopes: string | null }
  | { ok: false; error: string };

/** Asks GitHub who the token belongs to. Nothing is stored here. */
export async function verifyGitHubToken(token: string): Promise<TokenCheck> {
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token.trim()}` },
    });
    if (res.status === 401) return { ok: false, error: 'GitHub rejected this token. Check that you copied all of it and that it has not expired.' };
    if (!res.ok) return { ok: false, error: `GitHub responded with HTTP ${res.status}. Try again in a moment.` };
    const j = await res.json();
    return { ok: true, login: j.login, scopes: res.headers.get('x-oauth-scopes') };
  } catch {
    return { ok: false, error: 'Could not reach GitHub. Check your connection and try again.' };
  }
}
