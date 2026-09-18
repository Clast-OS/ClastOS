import { useState } from 'react';

import type { PlotPropertiesProps } from '../../types';
import { useCanvas1Active, useCanvas1Status, useCanvas1Store } from '../store/canvas1Store';
import { parseCanvas1Config } from '../types';
import { useCanvas1Zones } from '../hooks/useCanvas1Zones';
import { inputClass, Row, CurveSection } from './Canvas1CurveSection';

/** Full properties for Canvas_1.0: document, track, curve, shading, zones. */
export default function Canvas1Properties({ config }: PlotPropertiesProps) {
  const { document, name } = useCanvas1Active();
  const { status, error } = useCanvas1Status();
  const selection = useCanvas1Store((s) => s.selection);
  const wanted = parseCanvas1Config(config).canvasId;

  if (!document) {
    return (
      <div className="p-3 text-xs text-slate-400">
        {status === 'error' && error ? error : 'No canvas selected.'}
        {wanted ? null : ' Pick one in the view.'}
      </div>
    );
  }

  const tracks = (document.panels ?? []).flatMap((p) => p.tracks ?? []);
  const track = tracks.find((t) => t.trackId === selection.trackId) ?? null;
  const curve =
    track?.curves?.find((c) => c.instanceId === selection.curveInstanceId) ?? null;

  return (
    <div className="flex flex-col gap-3 p-3 text-xs text-slate-200">
      <DocumentSection name={name} canvasId={document.canvasId} />
      {track && <TrackSection trackId={track.trackId} />}
      {curve && track && (
        <CurveSection trackId={track.trackId} instanceId={curve.instanceId} shading={selection.shading} />
      )}
      {track?.trackType === 'zones' && <ZonesSection trackId={track.trackId} canvasId={document.canvasId} />}
    </div>
  );
}

function DocumentSection({ name, canvasId }: { name: string | null; canvasId: string }) {
  const setWellSeparatorWidth = useCanvas1Store((s) => s.setWellSeparatorWidth);
  const renameCanvas = useCanvas1Store((s) => s.renameCanvas);
  const document = useCanvas1Store((s) => s.documents.find((d) => d.canvasId === canvasId));
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Canvas</h3>
      <Row label="Name">
        <input
          className={inputClass}
          value={draft ?? name ?? ''}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft !== null && draft.trim()) renameCanvas(canvasId, draft.trim());
            setDraft(null);
          }}
        />
      </Row>
      <Row label="Well gap">
        <input
          type="range"
          min={16}
          max={240}
          step={8}
          value={document?.wellSeparatorWidth ?? 48}
          onChange={(e) => setWellSeparatorWidth(Number(e.target.value))}
        />
      </Row>
    </section>
  );
}

function TrackSection({ trackId }: { trackId: string }) {
  const track = useCanvas1Store((s) =>
    s.documents
      .flatMap((d) => d.panels ?? [])
      .flatMap((p) => p.tracks ?? [])
      .find((t) => t.trackId === trackId),
  );
  const updateTrack = useCanvas1Store((s) => s.updateTrack);
  const removeTrack = useCanvas1Store((s) => s.removeTrack);
  const moveTrack = useCanvas1Store((s) => s.moveTrack);
  if (!track) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Track</h3>
      <Row label="Label">
        <input
          className={inputClass}
          value={track.label ?? ''}
          onChange={(e) => updateTrack(trackId, { label: e.target.value })}
        />
      </Row>
      <Row label="Width">
        <input
          type="number"
          className={inputClass}
          value={track.width}
          min={120}
          onChange={(e) => useCanvas1Store.getState().resizeTrack(trackId, Number(e.target.value))}
        />
      </Row>
      <Row label="Header">
        <select
          className={inputClass}
          value={track.headerTemplate ?? 'classic'}
          onChange={(e) => updateTrack(trackId, { headerTemplate: e.target.value as 'classic' | 'compact' })}
        >
          <option value="classic">Classic</option>
          <option value="compact">Compact</option>
        </select>
      </Row>
      <div className="flex gap-1">
        <button type="button" className="rounded-[6px] border border-elevated px-2 py-1 text-[11px]" onClick={() => moveTrack(trackId, -1)}>
          ← Move
        </button>
        <button type="button" className="rounded-[6px] border border-elevated px-2 py-1 text-[11px]" onClick={() => moveTrack(trackId, 1)}>
          Move →
        </button>
        <button type="button" className="rounded-[6px] border border-red-900 px-2 py-1 text-[11px] text-red-300" onClick={() => removeTrack(trackId)}>
          Delete
        </button>
      </div>
    </section>
  );
}

function ZonesSection({ trackId, canvasId }: { trackId: string; canvasId: string }) {
  void canvasId;
  const document = useCanvas1Store((s) => s.documents.find((d) => d.panels?.some((p) => p.tracks?.some((t) => t.trackId === trackId))));
  const zones = useCanvas1Zones(document ?? null);
  const dataset = zones.datasetForTrack(trackId);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  if (!dataset) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Zones</h3>
        <div className="text-[11px] text-slate-500">No dataset bound. Use “Create zones here” on the canvas.</div>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Zones · {dataset.name}</h3>
      <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
        {dataset.slots.map((slot) => (
          <div key={slot.id} className="flex items-center gap-2">
            <input
              type="color"
              value={slot.color ?? '#E74C3C'}
              onChange={(e) => void zones.recolorSlot(dataset.id, slot.id, e.target.value)}
            />
            {renaming === slot.id ? (
              <input
                autoFocus
                className={inputClass}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => {
                  void zones.renameSlot(dataset.id, slot.id, nameDraft.trim());
                  setRenaming(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  if (e.key === 'Escape') setRenaming(null);
                }}
              />
            ) : (
              <button
                type="button"
                className="flex-1 truncate text-left text-xs text-slate-200 hover:text-white"
                onClick={() => {
                  setRenaming(slot.id);
                  setNameDraft(slot.zone_name ?? '');
                }}
              >
                {slot.zone_name ?? <span className="text-slate-500">(unnamed)</span>}
              </button>
            )}
            <span className="font-jetbrains text-[10px] text-slate-500">
              {slot.top_md.toFixed(1)}–{slot.base_md.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
      <div className="flex gap-1">
        <button type="button" className="rounded-[6px] border border-elevated px-2 py-1 text-[11px]" onClick={() => zones.startCreation(trackId)}>
          Split mode
        </button>
        <button type="button" className="rounded-[6px] border border-elevated px-2 py-1 text-[11px]" onClick={() => void zones.undo(dataset.id)}>
          Undo
        </button>
      </div>
      {zones.error && <div className="text-[11px] text-red-400">{zones.error}</div>}
    </section>
  );
}
