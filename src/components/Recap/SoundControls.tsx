import React, { useRef, useState } from 'react';
import { Volume2, VolumeX, Upload } from 'lucide-react';
import { recapSound } from '../../services/recapSound.ts';
import { TRACKS, type TrackId } from '../../services/recapMusic.ts';

interface SoundControlsProps {
  settings: typeof recapSound.settings;
  onChange: () => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

export const SoundControls: React.FC<SoundControlsProps> = ({ settings, onChange, onError, disabled }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  const set = (patch: Parameters<typeof recapSound.update>[0]) => {
    recapSound.unlock();
    recapSound.update(patch);
    onChange();
  };

  const pickFile = async (file?: File) => {
    if (!file) return;
    setLoading(true);
    try {
      await recapSound.loadCustom(file);
      onChange();
    } catch {
      onError('Could not read that audio file');
    } finally {
      setLoading(false);
    }
  };

  const field = 'min-h-[40px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-medium text-neutral-800 dark:text-neutral-200';

  return (
    <fieldset disabled={disabled} className="mt-4 max-w-xl mx-auto flex flex-wrap items-center justify-center gap-2.5 disabled:opacity-60">
      <legend className="sr-only">Sound</legend>
      <button type="button" aria-pressed={!settings.enabled} onClick={() => set({ enabled: !settings.enabled })} className={`${field} inline-flex items-center gap-2 px-3`}>
        {settings.enabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        <span>{settings.enabled ? 'Sound on' : 'Sound off'}</span>
      </button>
      <select
        aria-label="Music"
        value={settings.track}
        onChange={(e) => set({ track: e.target.value as TrackId, enabled: true })}
        className={`${field} px-3 bg-transparent max-w-full`}
      >
        {TRACKS.map((t) => <option key={t.id} value={t.id} className="text-black">{t.label}</option>)}
        {recapSound.customName && <option value="custom" className="text-black">🎵 {recapSound.customName}</option>}
      </select>
      <button type="button" onClick={() => fileRef.current?.click()} className={`${field} inline-flex items-center gap-2 px-3`}>
        <Upload className="w-4 h-4" />
        <span>{loading ? 'Loading…' : 'Use my own song'}</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ''; }}
      />
      <label className="inline-flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
        <span>Volume</span>
        <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => set({ volume: Number(e.target.value) })} className="w-28" />
      </label>
      <label className="inline-flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400">
        <input type="checkbox" checked={settings.effects} onChange={(e) => set({ effects: e.target.checked })} />
        <span>Sound effects</span>
      </label>
      <p className="w-full text-center text-xs text-neutral-500 dark:text-neutral-400">
        Videos use these settings. Only upload a song you have the right to use; it stays on your device.
      </p>
    </fieldset>
  );
};
