import React from 'react';
import { ArrowDownToLine, User, Clapperboard, Trophy, Link2 } from 'lucide-react';
import type { AppTab } from '../types/index.ts';
import { currentSeason } from '../services/recapSeason.ts';

export const TOOLS: { id: AppTab; label: string; short: string; Icon: React.ComponentType<{ className?: string }>; isNew?: boolean }[] = [
  { id: 'downloader', label: 'Universal Downloader', short: 'Download', Icon: ArrowDownToLine },
  { id: 'user-checker', label: 'Username Checker', short: 'Profiles', Icon: User },
  { id: 'recap', label: 'Year Recap', short: 'Recap', Icon: Clapperboard, isNew: true },
  { id: 'leaderboards', label: 'Leaderboards', short: 'Top', Icon: Trophy, isNew: true },
  { id: 'link-preview', label: 'Link Preview', short: 'Preview', Icon: Link2, isNew: true },
];

/** Recap is listed only in season, or while someone is on it (for example from a shared link). */
export const visibleTools = (activeTab: AppTab) =>
  TOOLS.filter((t) => t.id !== 'recap' || activeTab === 'recap' || currentSeason() !== null);

interface ToolTabsProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
}

/**
 * Tool switcher for tablets: labelled pills. Phones use the floating MobileDock at the bottom instead,
 * and desktop uses the sidebar.
 */
export const ToolTabs: React.FC<ToolTabsProps> = ({ activeTab, onChangeTab }) => (
  <div className="hidden sm:flex justify-center mb-6 lg:hidden">
    <div
      role="tablist"
      aria-label="DropGit tools"
      className="grid grid-flow-col auto-cols-fr gap-1 w-full sm:w-auto sm:flex sm:items-center p-1 sm:p-1.5 rounded-2xl bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/15 backdrop-blur-md shadow-sm"
    >
      {visibleTools(activeTab).map(({ id, label, short, Icon, isNew }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={activeTab === id}
          aria-label={label}
          onClick={() => onChangeTab(id)}
          className={`relative min-w-0 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-4 py-2 min-h-[52px] sm:min-h-[40px] rounded-xl text-[10px] leading-tight sm:text-sm font-bold transition-all ${
            activeTab === id
              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-md'
              : 'text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white'
          }`}
        >
          <Icon className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />
          <span className="sm:hidden truncate max-w-full">{short}</span>
          <span className="hidden sm:inline whitespace-nowrap">{label}</span>
          {isNew && activeTab !== id && (
            <>
              <span aria-hidden="true" className="sm:hidden absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="hidden sm:inline px-1.5 py-0.5 text-[9px] uppercase font-extrabold bg-emerald-500 text-white rounded-md">New</span>
            </>
          )}
        </button>
      ))}
    </div>
  </div>
);
