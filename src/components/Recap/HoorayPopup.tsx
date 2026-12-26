import React, { useEffect, useState } from 'react';
import { recapSound } from '../../services/recapSound.ts';
import { PartyPopper, Play } from 'lucide-react';
import type { RecapStats } from '../../types/index.ts';

interface HoorayPopupProps {
  stats: RecapStats;
  onStart: () => void;
}

export const HoorayPopup: React.FC<HoorayPopupProps> = ({ stats, onStart }) => {
  const [soundOn, setSoundOn] = useState(() => recapSound.isEnabled());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onStart();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  const chips: [string, string][] = [
    [stats.total.toLocaleString(), 'contributions'],
    [String(stats.activeDays), 'active days'],
    [`${stats.longestStreak.length}d`, 'best streak'],
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hooray-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm recap-fade"
    >
      <div className="relative w-full max-w-sm rounded-3xl bg-white dark:bg-[#0f1218] border border-black/10 dark:border-white/10 shadow-2xl p-7 text-center recap-pop overflow-hidden">
        <div aria-hidden="true" className="absolute -top-16 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-emerald-400/25 blur-3xl" />
        <div className="relative">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 text-white flex items-center justify-center shadow-lg recap-bounce">
            <PartyPopper className="w-8 h-8" />
          </div>
          <h3 id="hooray-title" className="mt-5 text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-white">
            Hurray! 🎉
          </h3>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
            Your <strong>{stats.year}</strong> recap{stats.name ? <> for <strong>{stats.name}</strong></> : null} is ready.
          </p>
          <div className="mt-5 grid grid-cols-3 gap-2">
            {chips.map(([v, l], i) => (
              <div key={l} className="rounded-xl bg-black/5 dark:bg-white/5 py-2.5 recap-pop" style={{ animationDelay: `${0.15 + i * 0.1}s` }}>
                <div className="text-lg font-extrabold text-neutral-900 dark:text-white">{v}</div>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">{l}</div>
              </div>
            ))}
          </div>
          <button
            type="button"
            autoFocus
            onClick={onStart}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-xl text-sm font-bold text-white dark:text-black bg-neutral-900 dark:bg-white hover:opacity-90 active:scale-95 transition-all shadow-md"
          >
            <Play className="w-4 h-4" />
            <span>Start my recap</span>
          </button>
          <button
            type="button"
            onClick={() => { recapSound.update({ enabled: !soundOn }); setSoundOn(!soundOn); }}
            className="mt-3 text-xs font-semibold underline underline-offset-2 text-neutral-500 dark:text-neutral-400"
          >
            {soundOn ? 'Turn sound off' : 'Turn sound on'}
          </button>
        </div>
      </div>
    </div>
  );
};
