import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

interface TrackMenuProps<T extends string> {
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
  className?: string;
}

/** A styled replacement for <select>: the browser's own option list cannot be themed. */
export function TrackMenu<T extends string>({ value, options, onChange, className = '' }: TrackMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.id === value) ?? options[0];

  const items = () => Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  // Centre the menu under the button, then nudge it so it keeps a 12px margin from the screen edges.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const list = listRef.current;
    if (!open || !root || !list) return;
    const r = root.getBoundingClientRect();
    const left = r.left + r.width / 2 - list.offsetWidth / 2;
    const maxLeft = document.documentElement.clientWidth - 12 - list.offsetWidth;
    // set directly, so the position is final before the effect below scrolls to the menu
    list.style.marginLeft = `${Math.max(12, Math.min(left, maxLeft)) - left}px`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    items()[options.findIndex((o) => o.id === value)]?.focus({ preventScroll: true });
    listRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const outside = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === 'ArrowDown' ? (i + 1) % list.length :
      e.key === 'ArrowUp' ? (i - 1 + list.length) % list.length :
      e.key === 'Home' ? 0 :
      e.key === 'End' ? list.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    list[next]?.focus();
  };

  return (
    <div ref={rootRef} className="relative max-w-full" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Music: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
        className={`${className} inline-flex items-center gap-2 pl-3.5 pr-3 max-w-full`}
      >
        <span className="truncate">{current.label}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          ref={listRef}
          role="menu"
          aria-label="Music"
          className="recap-fade absolute left-1/2 -translate-x-1/2 top-full mt-2 z-30 w-72 max-w-[calc(100vw-2rem)] p-1.5 rounded-2xl bg-white dark:bg-[#0f1218] border border-black/10 dark:border-white/10 shadow-2xl text-left"
        >
          {options.map((o) => {
            const selected = o.id === value;
            return (
              <button
                key={o.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                tabIndex={-1}
                onClick={() => { onChange(o.id); close(); }}
                className={`w-full flex items-center justify-between gap-3 px-3 min-h-[42px] rounded-xl text-sm text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 focus:outline-none focus-visible:bg-black/5 dark:focus-visible:bg-white/10 ${selected ? 'font-bold bg-black/5 dark:bg-white/10' : 'font-medium'}`}
              >
                <span className="truncate">{o.label}</span>
                {selected && <Check className="w-4 h-4 shrink-0 text-emerald-500" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
