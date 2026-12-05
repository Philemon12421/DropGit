import React from 'react';

export const Sk: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden="true" className={`skeleton ${className}`} />
);

/** Generic page placeholder shown while a tool page loads. */
export const PageSkeleton: React.FC = () => (
  <section role="status" aria-label="Loading" className="pt-6 pb-20 md:pt-10">
    <div className="max-w-3xl mx-auto px-4 sm:px-6">
      <div className="flex justify-center mb-8">
        <Sk className="h-12 w-full max-w-md rounded-2xl" />
      </div>
      <div className="flex flex-col items-center gap-3 mb-8">
        <Sk className="h-3 w-40 rounded-full" />
        <Sk className="h-10 w-3/4 max-w-lg" />
        <Sk className="h-4 w-2/3 max-w-md rounded-full" />
      </div>
      <Sk className="h-16 w-full rounded-2xl mb-8" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Sk className="h-40 rounded-2xl" />
        <Sk className="h-40 rounded-2xl" />
      </div>
    </div>
    <span className="sr-only">Loading…</span>
  </section>
);

/** Skeleton that mirrors the link-preview card + live frame. */
export const LinkPreviewSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading preview" className="space-y-5">
    <div className="rounded-2xl glass-panel border border-black/10 dark:border-white/10 overflow-hidden">
      <Sk className="aspect-[1.91/1] w-full rounded-none" />
      <div className="p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <Sk className="h-[18px] w-[18px] rounded" />
          <Sk className="h-3 w-40 rounded-full" />
        </div>
        <Sk className="h-6 w-4/5" />
        <Sk className="h-3.5 w-full rounded-full" />
        <Sk className="h-3.5 w-2/3 rounded-full" />
        <Sk className="h-[42px] w-32 mt-2 rounded-xl" />
      </div>
    </div>
    <div className="rounded-2xl glass-panel border border-black/10 dark:border-white/10 p-3 sm:p-4">
      <div className="flex items-center justify-between mb-3">
        <Sk className="h-4 w-24 rounded-full" />
        <Sk className="h-8 w-28 rounded-lg" />
      </div>
      <Sk className="h-[320px] sm:h-[420px] w-full rounded-xl" />
    </div>
    <span className="sr-only">Loading preview…</span>
  </div>
);
