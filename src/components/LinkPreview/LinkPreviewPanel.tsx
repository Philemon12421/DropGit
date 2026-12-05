import React, { useEffect, useState } from 'react';
import { ExternalLink, Globe, Loader2, Monitor, Smartphone, Tablet, XCircle, Lock, RefreshCw } from 'lucide-react';
import { fetchLinkPreview } from '../../services/linkPreview.ts';
import { LinkPreviewSkeleton } from '../Skeletons.tsx';
import type { LinkPreviewData } from '../../types/index.ts';

type Device = 'desktop' | 'tablet' | 'mobile';
const DEVICE_WIDTH: Record<Device, number> = { desktop: 1280, tablet: 820, mobile: 390 };

interface LinkPreviewPanelProps {
  url: string;
  /** Hide the live frame and show only the card. */
  cardOnly?: boolean;
}

/** Clean metadata card + scaled live iframe for any public link. */
export const LinkPreviewPanel: React.FC<LinkPreviewPanelProps> = ({ url, cardOnly = false }) => {
  const [data, setData] = useState<LinkPreviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [device, setDevice] = useState<Device>('desktop');
  const [frameKey, setFrameKey] = useState(0);
  const [imgOk, setImgOk] = useState(true);
  const [snapshotOk, setSnapshotOk] = useState(true);
  const [boxWidth, setBoxWidth] = useState(0);
  const boxRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setData(null);
    setImgOk(true);
    setSnapshotOk(true);
    fetchLinkPreview(url).then((r) => {
      if (!alive) return;
      setLoading(false);
      if (r.success && r.data) setData(r.data);
      else setError(r.error || 'Could not preview this link.');
    });
    return () => { alive = false; };
  }, [url]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    ro.observe(el);
    setBoxWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [data, device]);

  if (loading) return <LinkPreviewSkeleton />;

  if (error || !data) {
    return (
      <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm flex items-start gap-3">
        <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
        <span>{error}</span>
      </div>
    );
  }

  const isHttps = data.finalUrl.startsWith('https://');
  const frameW = DEVICE_WIDTH[device];
  const available = Math.max(boxWidth, 1);
  const scale = Math.min(1, available / frameW);
  const frameH = device === 'mobile' ? 760 : device === 'tablet' ? 900 : 760;
  const snapshot = `https://image.thum.io/get/width/1200/crop/800/${data.finalUrl}`;

  return (
    <div className="space-y-5">
      {/* Clean card */}
      <article className="rounded-2xl glass-panel border border-black/10 dark:border-white/10 shadow-xl overflow-hidden">
        {data.image && imgOk && (
          <div className="aspect-[1.91/1] bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
            <img
              src={data.image}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgOk(false)}
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2.5 text-xs text-neutral-500 dark:text-neutral-400 mb-2 min-w-0">
            {data.favicon ? (
              <img src={data.favicon} alt="" width={18} height={18} referrerPolicy="no-referrer" className="w-[18px] h-[18px] rounded shrink-0"
                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
            ) : (
              <Globe className="w-4 h-4 shrink-0" />
            )}
            <span className="font-semibold truncate">{data.siteName || data.host}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 shrink-0">
              {isHttps && <Lock className="w-3 h-3" />}
              <span className="font-mono truncate">{data.host}</span>
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold tracking-tight text-neutral-900 dark:text-white break-words">
            {data.title}
          </h3>
          {data.description && (
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed line-clamp-3">{data.description}</p>
          )}
          <div className="mt-4">
            <a
              href={data.finalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 min-h-[42px] text-sm font-semibold text-white dark:text-black bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-100 rounded-xl shadow-sm active:scale-95 transition-all"
            >
              <span>Open site</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </article>

      {data.source && data.source !== 'server' && (
        <p className="text-xs text-neutral-500 dark:text-neutral-400 -mt-2">
          {data.source === 'microlink'
            ? 'Preview details came from a public metadata service (the DropGit API was unreachable).'
            : 'Limited preview: details could not be loaded, but the live view below still works.'}
        </p>
      )}

      {/* Live preview */}
      {!cardOnly && (
        <div className="rounded-2xl glass-panel border border-black/10 dark:border-white/10 shadow-sm p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-sm font-bold text-neutral-900 dark:text-white pl-1">Live preview</span>
            <div className="flex items-center gap-1">
              <div className="flex p-1 rounded-lg bg-black/5 dark:bg-white/10" role="group" aria-label="Device size">
                {([['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]] as const).map(([d, Icon]) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDevice(d)}
                    aria-pressed={device === d}
                    aria-label={`${d} width`}
                    className={`p-2 rounded-md transition-colors ${device === d ? 'bg-white dark:bg-neutral-800 shadow-sm text-neutral-900 dark:text-white' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'}`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                ))}
              </div>
              {data.embeddable && (
                <button type="button" onClick={() => setFrameKey((k) => k + 1)} aria-label="Reload preview"
                  className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors">
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div ref={boxRef} className="w-full">
            <div
              className="mx-auto rounded-xl overflow-hidden border border-black/10 dark:border-white/10 bg-white shadow-inner"
              style={{ width: frameW * scale, height: frameH * scale }}
            >
              {data.embeddable ? (
                <iframe
                  key={frameKey}
                  src={data.finalUrl}
                  title={`Live preview of ${data.host}`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  style={{ width: frameW, height: frameH, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0 }}
                />
              ) : snapshotOk ? (
                <img
                  src={snapshot}
                  alt={`Snapshot of ${data.host}`}
                  loading="lazy"
                  onError={() => setSnapshotOk(false)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-neutral-500 bg-neutral-50 dark:bg-neutral-900">
                  A live frame isn't available for this site.
                </div>
              )}
            </div>
          </div>

          {!data.embeddable && (
            <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              {data.embedBlockedReason || 'This site cannot be embedded.'} Showing a static snapshot instead (via thum.io). Use “Open site” for the real thing.
            </p>
          )}
          {data.embeddable && (
            <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
              Some sites still refuse to load inside a frame. If it stays blank, use “Open site”.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
