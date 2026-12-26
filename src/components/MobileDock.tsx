import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Info } from 'lucide-react';
import { visibleTools } from './ToolTabs.tsx';
import type { AppTab } from '../types/index.ts';

interface MobileDockProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
}

const PAGES = [
  { href: '/blog', label: 'Blog', Icon: BookOpen },
  { href: '/about', label: 'About', Icon: Info },
];

/**
 * Floating, glassy bottom dock for phones and tablets (the sidebar takes over from lg).
 * Four items are visible at a time; swipe sideways for the rest. Snaps to whole items.
 */
export const MobileDock: React.FC<MobileDockProps> = ({ activeTab, onChangeTab }) => {
  const scroller = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: true });

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  // Keep the active tool in view (e.g. when a deep link opens "Link preview")
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [activeTab]);

  // Fade the edge that has more items behind it
  const fade = `linear-gradient(to right, ${edge.left ? 'transparent 0, #000 22px' : '#000 0'}, ${edge.right ? '#000 calc(100% - 22px), transparent 100%' : '#000 100%'})`;

  const item =
    'relative shrink-0 basis-1/4 snap-start flex flex-col items-center justify-center gap-1 min-h-[56px] rounded-2xl text-[10px] leading-tight font-bold transition-all duration-200 active:scale-95';

  return (
    <nav
      aria-label="DropGit tools"
      className="lg:hidden fixed inset-x-3 sm:inset-x-8 z-40 mx-auto max-w-md sm:max-w-lg"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
    >
      <div className="rounded-[28px] p-1.5 bg-white/55 dark:bg-neutral-900/50 backdrop-blur-2xl backdrop-saturate-150 border border-white/60 dark:border-white/10 shadow-[0_12px_40px_-8px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.5)] dark:shadow-[0_12px_40px_-8px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.08)]">
        <div
          ref={scroller}
          onScroll={measure}
          className="flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ WebkitMaskImage: fade, maskImage: fade }}
        >
          {visibleTools(activeTab).map(({ id, label, short, Icon, isNew }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                onClick={() => onChangeTab(id)}
                className={`${item} ${
                  active
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-lg'
                    : 'text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-full px-0.5">{short}</span>
                {isNew && !active && <span aria-hidden="true" className="absolute top-2 right-[26%] w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              </button>
            );
          })}
          {PAGES.map(({ href, label, Icon }) => (
            <a
              key={href}
              href={href}
              className={`${item} text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </a>
          ))}
        </div>
      </div>
    </nav>
  );
};
