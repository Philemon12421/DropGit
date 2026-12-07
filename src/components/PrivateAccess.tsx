import React, { useEffect, useState } from 'react';
import { X, Lock, LockOpen, ShieldCheck, Loader2, ExternalLink, Eye, EyeOff, Check } from 'lucide-react';
import {
  clearGitHubToken, getGitHubToken, isTokenRemembered, saveGitHubToken, TOKEN_EVENT, verifyGitHubToken,
} from '../services/githubToken.ts';

/** Small hook: is a private-access token connected right now? */
export function useHasToken(): boolean {
  const [has, setHas] = useState(() => !!getGitHubToken());
  useEffect(() => {
    const on = () => setHas(!!getGitHubToken());
    window.addEventListener(TOKEN_EVENT, on);
    return () => window.removeEventListener(TOKEN_EVENT, on);
  }, []);
  return has;
}

/** The chip shown under the URL box. */
export const PrivateAccessChip: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const connected = useHasToken();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2.5 min-h-[30px] rounded-md text-xs font-semibold border transition-colors ${
        connected
          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          : 'bg-black/5 dark:bg-white/5 border-black/5 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
      }`}
    >
      {connected ? <LockOpen className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
      {connected ? 'Private repos on' : 'Private repos'}
    </button>
  );
};

const STEP = 'text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed';

export const PrivateAccessModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const connected = useHasToken();
  const [token, setToken] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [who, setWho] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(''); setToken(''); setShow(false); setRemember(isTokenRemembered());
    const t = getGitHubToken();
    setWho(null);
    if (t) verifyGitHubToken(t).then((r) => r.ok && setWho(r.login));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = token.trim();
    if (!t || busy) return;
    setBusy(true); setError('');
    const r = await verifyGitHubToken(t);
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    saveGitHubToken(t, remember);
    setWho(r.login);
    setToken('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="pa-title" className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto glass-dropdown rounded-t-2xl sm:rounded-2xl p-5 sm:p-7 shadow-2xl border border-black/10 dark:border-white/10">
        <div className="flex items-center justify-between pb-4 border-b border-black/5 dark:border-white/5 mb-5">
          <h3 id="pa-title" className="text-base font-bold text-neutral-900 dark:text-white inline-flex items-center gap-2">
            <Lock className="w-4 h-4" /> Download private repositories
          </h3>
          <button onClick={onClose} aria-label="Close" className="p-2 -mr-2 text-neutral-400 hover:text-neutral-800 dark:hover:text-white rounded-md"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-900 dark:text-emerald-200 text-xs leading-relaxed mb-5">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Your token stays in <b>your browser</b> and is only sent to GitHub (api.github.com). It never goes to DropGit’s servers.</span>
        </div>

        {connected ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <Check className="w-4 h-4" /> Connected{who ? <> as <span className="font-mono">@{who}</span></> : null}
            </div>
            <p className={STEP}>Paste a link to any private repository, folder or file you can access, then download it as usual. Previews of private files work too.</p>
            <button type="button" onClick={() => { clearGitHubToken(); setWho(null); }} className="w-full min-h-[44px] text-sm font-semibold rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors">
              Disconnect and forget token
            </button>
          </div>
        ) : (
          <form onSubmit={connect} className="space-y-4">
            <ol className="space-y-2.5 list-decimal pl-5">
              <li className={STEP}>
                Create a token on GitHub:{' '}
                <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2 inline-flex items-center gap-0.5">fine-grained <ExternalLink className="w-3 h-3" /></a>
                {' '}(pick the repositories, then <b>Contents: Read-only</b>) or{' '}
                <a href="https://github.com/settings/tokens/new?scopes=repo&description=DropGit%20private%20download" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2 inline-flex items-center gap-0.5">classic <ExternalLink className="w-3 h-3" /></a>
                {' '}(tick <b>repo</b>).
              </li>
              <li className={STEP}>Copy the token and paste it below.</li>
            </ol>

            <label className="relative block">
              <span className="sr-only">GitHub token</span>
              <input
                type={show ? 'text' : 'password'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="github_pat_… or ghp_…"
                autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                className="w-full min-h-[48px] pl-3.5 pr-11 font-mono text-sm rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide token' : 'Show token'} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-neutral-400 hover:text-neutral-800 dark:hover:text-white">
                {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-neutral-600 dark:text-neutral-300 cursor-pointer">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-0.5 w-4 h-4 accent-emerald-600" />
              <span>Remember on this device. Leave off to forget it when you close the tab. Don’t tick this on a shared computer.</span>
            </label>

            {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}

            <button type="submit" disabled={!token.trim() || busy} className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-black disabled:opacity-50 active:scale-[0.99] transition">
              {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Checking…</> : <><LockOpen className="w-4 h-4" /> Connect</>}
            </button>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Tip: use a fine-grained token limited to the repos you need, with a short expiry. You can revoke it any time at github.com/settings/tokens.
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
