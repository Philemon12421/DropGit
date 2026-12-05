import React from 'react';
import { ArrowDownToLine, User, Clapperboard, Trophy, Link2 } from 'lucide-react';
import type { AppTab } from '../types/index.ts';

export const TOOLS: { id: AppTab; label: string; short: string; Icon: React.ComponentType<{ className?: string }>; isNew?: boolean }[] = [
  { id: 'downloader', label: 'Universal Downloader', short: 'Downloader', Icon: ArrowDownToLine },
  { id: 'user-checker', label: 'Username Checker', short: 'Profiles', Icon: User },
  { id: 'recap', label: 'Year Recap', short: 'Recap', Icon: Clapperboard, isNew: true },
  { id: 'leaderboards', label: 'Leaderboards', short: 'Top 50', Icon: Trophy, isNew: true },
  { id: 'link-preview', label: 'Link Preview', short: 'Preview', Icon: Link2, isNew: true },
];

interface ToolTabsProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
}

/** Scrollable pill switcher used at the top of every tool page (works down to 320px wide). */
export const ToolTabs: React.FC<ToolTabsProps> = ({ activeTab, onChangeTab }) => (
  <div className="flex justify-center mb-6 -mx-4 sm:mx-0 lg:hidden">
    <div
      role="tablist"
      aria-label="DropGit tools"
      className="flex items-center gap-1 p-1.5 rounded-2xl bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/15 backdrop-blur-md shadow-sm max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden mx-4 sm:mx-0"
    >
      {TOOLS.map(({ id, label, short, Icon, isNew }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={activeTab === id}
          onClick={() => onChangeTab(id)}
          className={`shrink-0 inline-flex items-center gap-2 px-3 sm:px-4 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${
            activeTab === id
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-md'
              : 'text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white'
          }`}
        >
          <Icon className="w-4 h-4" />
          <span className="sm:hidden">{short}</span>
          <span className="hidden sm:inline">{label}</span>
          {isNew && activeTab !== id && (
            <span className="px-1.5 py-0.5 text-[9px] uppercase font-extrabold bg-emerald-500 text-white rounded-md">New</span>
          )}
        </button>
      ))}
    </div>
  </div>
);
