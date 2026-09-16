import { useEffect, useRef, useState } from 'react';

import { useCanvas1Store } from '../store/canvas1Store';

export default function Canvas1JumpDialog({ onClose }: { onClose: () => void }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = () => {
    const target = Number.parseFloat(draft);
    if (!Number.isFinite(target)) {
      setError('Depth must be a valid number.');
      return;
    }
    const viewport = useCanvas1Store.getState().viewport;
    if (!viewport) {
      onClose();
      return;
    }
    const span = viewport.depthTo - viewport.depthFrom;
    useCanvas1Store.getState().setViewport({ depthFrom: target - span / 2, depthTo: target + span / 2 });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onMouseDown={onClose}>
      <div
        className="flex w-64 flex-col gap-2 rounded-[6px] border border-elevated bg-surface p-3"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="text-sm font-semibold text-white">Jump to depth</div>
        <input
          ref={inputRef}
          className="rounded-[6px] border border-elevated bg-base px-2 py-1 font-jetbrains text-sm text-white"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
            if (e.key === 'Escape') onClose();
          }}
          placeholder="e.g. 2450.5"
        />
        {error && <div className="text-[11px] text-red-400">{error}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" className="px-2 py-1 text-xs text-slate-400" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="rounded-[6px] bg-accentColor px-3 py-1 text-xs text-white"
            onClick={submit}
          >
            Go
          </button>
        </div>
      </div>
    </div>
  );
}
