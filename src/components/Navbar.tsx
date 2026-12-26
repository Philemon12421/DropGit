import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine, Moon, Sun, History, Settings, Menu, X, Star, BookOpen, HelpCircle, Newspaper, Workflow,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { visibleTools } from './ToolTabs.tsx';
import type { AppTab } from '../types/index.ts';

interface NavbarProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onScrollToHero: () => void;
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
}

export const SIDEBAR_WIDTH_CLASS = 'lg:pl-64';

const Brand: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <a
    href="/"
    onClick={(e) => {
      e.preventDefault();
      onClick();
    }}
    className="flex items-center gap-2.5 group rounded-lg min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white"
  >
    <div className="w-9 h-9 rounded-xl bg-black dark:bg-white flex items-center justify-center text-white dark:text-black shadow-sm transition-transform duration-200 group-hover:scale-105 group-hover:rotate-3">
      <ArrowDownToLine className="w-4 h-4" />
    </div>
    <div className="leading-tight">
      <span className="block text-lg font-extrabold tracking-tight text-neutral-900 dark:text-white">DropGit</span>
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
        GitHub toolkit
      </span>
    </div>
  </a>
);

const sectionLabel = 'px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400 dark:text-neutral-500';
const itemBase =
  'w-full flex items-center gap-3 px-3 min-h-[42px] rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black dark:focus-visible:ring-white';
const itemIdle = 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 hover:text-neutral-950 dark:hover:text-white';

interface PanelProps extends NavbarProps {
  onNavigate?: () => void; // called after any navigation (closes the mobile drawer)
}

const SidebarPanel: React.FC<PanelProps> = ({
  darkMode, onToggleDarkMode, onOpenHistory, onOpenSettings, onScrollToHero, activeTab, onChangeTab, onNavigate,
}) => {
  const done = () => onNavigate?.();

  const goSection = (id: string) => {
    onChangeTab('downloader');
    done();
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }, 120);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 pt-5 pb-4">
        <Brand
          onClick={() => {
            onChangeTab('downloader');
            onScrollToHero();
            done();
          }}
        />
      </div>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 pb-4 space-y-6">
        <div>
          <p className={sectionLabel}>Tools</p>
          <ul className="space-y-1">
            {visibleTools(activeTab).map(({ id, label, Icon, isNew }) => {
              const active = activeTab === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      onChangeTab(id);
                      done();
                    }}
                    className={`${itemBase} ${
                      active
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-sm'
                        : itemIdle
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                    {isNew && !active && (
                      <span className="ml-auto px-1.5 py-0.5 text-[9px] uppercase font-extrabold bg-emerald-500 text-white rounded-md">
                        New
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <p className={sectionLabel}>Explore</p>
          <ul className="space-y-1">
            <li>
              <button type="button" onClick={() => goSection('how-it-works')} className={`${itemBase} ${itemIdle}`}>
                <Workflow className="w-4 h-4 shrink-0" />
                <span>How it works</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={() => goSection('faq')} className={`${itemBase} ${itemIdle}`}>
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>FAQ</span>
              </button>
            </li>
            <li>
              <a href="/blog" className={`${itemBase} ${itemIdle}`}>
                <Newspaper className="w-4 h-4 shrink-0" />
                <span>Blog</span>
              </a>
            </li>
            <li>
              <a href="/about" className={`${itemBase} ${itemIdle}`}>
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>About</span>
              </a>
            </li>
          </ul>
        </div>

        <div>
          <p className={sectionLabel}>Workspace</p>
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => {
                  onOpenHistory();
                  done();
                }}
                className={`${itemBase} ${itemIdle}`}
              >
                <History className="w-4 h-4 shrink-0" />
                <span>Download history</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  onOpenSettings();
                  done();
                }}
                className={`${itemBase} ${itemIdle}`}
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span>Settings</span>
              </button>
            </li>
          </ul>
        </div>
      </nav>

      <div className="px-3 py-4 border-t border-black/5 dark:border-white/10 space-y-2">
        <PWAInstallButton variant="nav" />
        <div className="flex items-center gap-2">
          <a
            href="https://github.com/Philemon12421/DropGit"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold rounded-xl border border-black/10 dark:border-white/10 text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span>Star on GitHub</span>
          </a>
          <button
            type="button"
            onClick={onToggleDarkMode}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle dark mode"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-black/10 dark:border-white/10 text-neutral-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};

export const Navbar: React.FC<NavbarProps> = (props) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { darkMode, onToggleDarkMode, onChangeTab, onScrollToHero } = props;

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className="hidden lg:block fixed inset-y-0 left-0 z-40 w-64 glass-panel border-r border-black/5 dark:border-white/10"
        aria-label="Sidebar"
      >
        <SidebarPanel {...props} />
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="lg:hidden sticky top-0 z-40 w-full glass-panel border-b border-black/5 dark:border-white/10">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <Brand
            onClick={() => {
              onChangeTab('downloader');
              onScrollToHero();
            }}
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle dark mode"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-neutral-700 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm animate-in fade-in duration-150" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[82%] max-w-xs bg-white dark:bg-[#0d0f14] shadow-2xl animate-in slide-in-from-left duration-200">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="absolute right-2 top-3 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
            <SidebarPanel {...props} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
};
