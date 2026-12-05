import React, { useState } from 'react';
import { Link2, ArrowRight } from 'lucide-react';
import { ToolTabs } from '../ToolTabs.tsx';
import { LinkPreviewPanel } from './LinkPreviewPanel.tsx';
import { normalizeUrlInput } from '../../services/linkPreview.ts';
import type { AppTab } from '../../types/index.ts';

interface LinkPreviewPageProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  initialUrl?: string;
}

const EXAMPLES = ['dropgit.vercel.app', 'github.com', 'vercel.com', 'developer.mozilla.org'];

export const LinkPreviewPage: React.FC<LinkPreviewPageProps> = ({ activeTab, onChangeTab, initialUrl = '' }) => {
  const [input, setInput] = useState(initialUrl);
  const [submitted, setSubmitted] = useState(initialUrl ? normalizeUrlInput(initialUrl) : '');

  const submit = (value = input) => {
    const n = normalizeUrlInput(value);
    if (n) setSubmitted(n);
  };

  return (
    <section className="relative pt-6 pb-20 md:pt-10 md:pb-28">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <ToolTabs activeTab={activeTab} onChangeTab={onChangeTab} />

        <div className="text-center max-w-2xl mx-auto mb-8">
          <div className="text-[11px] sm:text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400 mb-3 uppercase">
            Link Preview · See before you click
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-900 dark:text-white mb-4">
            Live Site Preview
          </h2>
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed text-balance">
            Paste any link to get a clean preview card and a live view of the page, at desktop, tablet or phone width.
          </p>
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); submit(); }}
          className="glass-panel rounded-2xl p-2 sm:p-2.5 shadow-xl border border-black/10 dark:border-white/10 mb-4"
        >
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 ml-3 text-neutral-400 shrink-0" />
            <input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste a link, e.g. example.com"
              aria-label="Link to preview"
              className="flex-1 min-w-0 bg-transparent py-2.5 text-sm sm:text-base font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 min-h-[44px] text-sm font-semibold text-white dark:text-black bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-100 disabled:opacity-50 rounded-xl transition-all shadow-sm active:scale-95 shrink-0"
            >
              <span>Preview</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>

        <div className="flex items-center justify-center gap-2 flex-wrap text-xs text-neutral-500 dark:text-neutral-400 mb-8">
          <span>Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => { setInput(ex); submit(ex); }}
              className="px-2.5 py-1 rounded-lg font-medium border bg-black/5 dark:bg-white/5 border-black/5 dark:border-white/10 hover:border-black/20 dark:hover:border-white/20 text-neutral-700 dark:text-neutral-300 transition-colors"
            >
              {ex}
            </button>
          ))}
        </div>

        {submitted && <LinkPreviewPanel key={submitted} url={submitted} />}
      </div>
    </section>
  );
};
