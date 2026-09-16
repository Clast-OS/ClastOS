import { useState } from 'react';

import { useProjectStore } from '../../../shared/stores/projectStore';
import { useCanvas1Store } from '../store/canvas1Store';
import { resolveDefaultWell } from '../wellResolve';
import { fetchWellAutoLayout, fetchWellCurves, fetchWellDepthRange } from '../api';
import { buildAutoLayoutCanvas, buildTemplateCanvas } from '../render/builder';
import { getLayoutTemplate, LAYOUT_TEMPLATES } from '../render/templates';

export default function Canvas1Toolbar({ onSelectCanvas }: { onSelectCanvas: (canvasId: string) => void }) {
  const documents = useCanvas1Store((s) => s.documents);
  const names = useCanvas1Store((s) => s.names);
  const activeCanvasId = useCanvas1Store((s) => s.activeCanvasId);
  const saveStatus = useCanvas1Store((s) => (s.activeCanvasId ? (s.saveStatus[s.activeCanvasId] ?? null) : null));
  const wells = useProjectStore((s) => s.wells);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [openMenuOpen, setOpenMenuOpen] = useState(false);
  const [wellId, setWellId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createFromTemplate = async (templateId: string) => {
    const template = getLayoutTemplate(templateId);
    if (!template || !wellId || busy) return;
    const well = wells.find((w) => w.well_id === wellId);
    if (!well) return;
    setBusy(true);
    setError(null);
    try {
      const state = useCanvas1Store.getState();
      if (templateId === 'empty') {
        state.createCanvas(`${well.well_name} - Canvas 1.0`);
      } else if (templateId === 'auto_layout') {
        const [layout, range] = await Promise.all([
          fetchWellAutoLayout(wellId),
          fetchWellDepthRange(wellId),
        ]);
        const doc = buildAutoLayoutCanvas(
          `${well.well_name} - Auto Layout`,
          layout,
          range.depth_from,
          range.depth_to,
          wellId,
          well.well_name,
        );
        await state.addDocument(doc, doc.name);
      } else {
        const [catalog, range] = await Promise.all([
          fetchWellCurves(wellId),
          fetchWellDepthRange(wellId),
        ]);
        const doc = buildTemplateCanvas(template, wellId, well.well_name, catalog, range.depth_from, range.depth_to);
        await state.addDocument(doc, doc.name);
      }
      setTemplateOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create canvas.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-elevated bg-base px-2 py-1">
      <button
        type="button"
        className="rounded-[6px] border border-elevated px-2 py-1 text-xs text-white hover:bg-elevated"
        onClick={() => useCanvas1Store.getState().createCanvas('Canvas 1.0')}
      >
        + New
      </button>
      <div className="relative">
        <button
          type="button"
          className="rounded-[6px] border border-elevated px-2 py-1 text-xs text-white hover:bg-elevated"
          onClick={() => setOpenMenuOpen((v) => !v)}
        >
          Open…
        </button>
        {openMenuOpen && (
          <div className="absolute left-0 top-8 z-50 flex max-h-64 w-56 flex-col gap-1 overflow-y-auto rounded-[6px] border border-elevated bg-surface p-1">
            {documents.length === 0 && (
              <div className="px-2 py-1 text-[11px] text-slate-500">No canvases yet.</div>
            )}
            {documents.map((d) => (
              <button
                key={d.canvasId}
                type="button"
                className={`rounded-[4px] px-2 py-1 text-left text-xs hover:bg-elevated ${
                  d.canvasId === activeCanvasId ? 'text-white' : 'text-slate-300'
                }`}
                onClick={() => {
                  setOpenMenuOpen(false);
                  onSelectCanvas(d.canvasId);
                }}
              >
                {names[d.canvasId] ?? d.canvasId}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="relative">
        <button
          type="button"
          className="rounded-[6px] border border-elevated px-2 py-1 text-xs text-white hover:bg-elevated"
          onClick={() => {
            if (!wellId) {
              const resolved = resolveDefaultWell();
              if (resolved) setWellId(resolved.wellId);
            }
            setTemplateOpen((v) => !v);
          }}
        >
          Template…
        </button>
        {templateOpen && (
          <div className="absolute left-0 top-8 z-50 flex w-64 flex-col gap-2 rounded-[6px] border border-elevated bg-surface p-2">
            <select
              className="rounded-[6px] border border-elevated bg-base px-2 py-1 text-xs text-white"
              value={wellId}
              onChange={(e) => setWellId(e.target.value)}
            >
              <option value="">Pick a well…</option>
              {wells.map((w) => (
                <option key={w.well_id} value={w.well_id}>
                  {w.well_name}
                </option>
              ))}
            </select>
            {LAYOUT_TEMPLATES.filter((t) => t.id !== 'empty').map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={!wellId || busy}
                className="rounded-[6px] px-2 py-1 text-left text-xs text-white hover:bg-elevated disabled:opacity-40"
                onClick={() => void createFromTemplate(t.id)}
              >
                {t.label}
              </button>
            ))}
            {error && <div className="text-[11px] text-red-400">{error}</div>}
          </div>
        )}
      </div>
      <div className="flex flex-1 items-center gap-1 overflow-x-auto">
        {documents.map((d) => (
          <div
            key={d.canvasId}
            className={`flex shrink-0 items-center gap-1 rounded-[6px] px-2 py-1 text-xs ${
              d.canvasId === activeCanvasId ? 'bg-elevated text-white' : 'text-slate-400 hover:bg-elevated'
            }`}
          >
            <button type="button" onClick={() => onSelectCanvas(d.canvasId)}>
              {names[d.canvasId] ?? 'Canvas'}
            </button>
            <button
              type="button"
              aria-label="Close canvas"
              className="text-slate-500 hover:text-white"
              onClick={() => void useCanvas1Store.getState().deleteCanvas(d.canvasId)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="shrink-0 text-[11px] text-slate-500">
        {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved' : ''}
      </div>
      <CrosshairToggle />
    </div>
  );
}

function CrosshairToggle() {
  const enabled = useCanvas1Store((s) => s.crosshairEnabled);
  const setCrosshairEnabled = useCanvas1Store((s) => s.setCrosshairEnabled);
  return (
    <button
      type="button"
      title="Toggle crosshair"
      aria-pressed={enabled}
      className={`shrink-0 rounded-[6px] border border-elevated px-2 py-1 text-[11px] ${
        enabled ? 'text-white' : 'text-slate-500'
      }`}
      onClick={() => setCrosshairEnabled(!enabled)}
    >
      +
    </button>
  );
}
