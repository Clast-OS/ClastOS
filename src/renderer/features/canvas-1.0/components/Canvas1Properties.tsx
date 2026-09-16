import { useState } from 'react';

import type { PlotPropertiesProps } from '../../types';
import { getCurvePreset, CURVE_PRESETS } from '../render/presets';
import { useCanvas1Active, useCanvas1Status, useCanvas1Store } from '../store/canvas1Store';
import { parseCanvas1Config } from '../types';
import { useCanvas1Zones } from '../hooks/useCanvas1Zones';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-slate-300">
      <span className="text-slate-400">{label}</span>
      {children}
    </label>
  );
}

const inputClass =
  'w-28 rounded-[6px] border border-elevated bg-base px-2 py-1 text-xs text-white';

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

function CurveSection({ trackId, instanceId, shading }: { trackId: string; instanceId: string; shading: boolean }) {
  const track = useCanvas1Store((s) =>
    s.documents
      .flatMap((d) => d.panels ?? [])
      .flatMap((p) => p.tracks ?? [])
      .find((t) => t.trackId === trackId),
  );
  const curve = track?.curves?.find((c) => c.instanceId === instanceId) ?? null;
  const trackCurves = (track?.curves ?? []).filter((c) => c.instanceId !== instanceId);
  const updateCurve = useCanvas1Store((s) => s.updateCurve);
  const removeCurve = useCanvas1Store((s) => s.removeCurve);
  if (!curve) return null;
  const fill = curve.fill ?? { mode: 'none' as const };
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {shading ? 'Shading' : 'Curve'}
      </h3>
      <Row label="Name">
        <span className="text-slate-200">{curve.displayName || curve.curveName}</span>
      </Row>
      <Row label="Color">
        <input
          type="color"
          value={curve.color}
          onChange={(e) => updateCurve(instanceId, { color: e.target.value })}
        />
      </Row>
      <Row label="Width">
        <select
          className={inputClass}
          value={curve.lineWidth}
          onChange={(e) => updateCurve(instanceId, { lineWidth: Number(e.target.value) as 1 | 2 | 3 })}
        >
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3</option>
        </select>
      </Row>
      <Row label="Opacity">
        <input
          type="range"
          min={5}
          max={100}
          value={Math.round((curve.opacity ?? 1) * 100)}
          onChange={(e) => updateCurve(instanceId, { opacity: Number(e.target.value) / 100 })}
        />
      </Row>
      <Row label="Scale">
        <select
          className={inputClass}
          value={curve.scaleType}
          onChange={(e) => updateCurve(instanceId, { scaleType: e.target.value as 'linear' | 'log' })}
        >
          <option value="linear">Linear</option>
          <option value="log">Log</option>
        </select>
      </Row>
      <Row label="Min">
        <input
          type="number"
          className={inputClass}
          value={curve.scaleMin}
          onChange={(e) => updateCurve(instanceId, { scaleMin: Number(e.target.value) })}
        />
      </Row>
      <Row label="Max">
        <input
          type="number"
          className={inputClass}
          value={curve.scaleMax}
          onChange={(e) => updateCurve(instanceId, { scaleMax: Number(e.target.value) })}
        />
      </Row>
      <Row label="Reversed">
        <input
          type="checkbox"
          checked={curve.scaleReversed}
          onChange={(e) => updateCurve(instanceId, { scaleReversed: e.target.checked })}
        />
      </Row>
      <Row label="Preset">
        <select
          className={inputClass}
          defaultValue=""
          onChange={(e) => {
            const preset = e.target.value ? getCurvePreset(e.target.value) : null;
            if (preset) updateCurve(instanceId, { ...preset.updates });
            e.target.value = '';
          }}
        >
          <option value="">Apply…</option>
          {CURVE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Fill">
        <select
          className={inputClass}
          value={fill.mode}
          onChange={(e) =>
            updateCurve(instanceId, {
              fill: { ...fill, mode: e.target.value as typeof fill.mode },
            })
          }
        >
          <option value="none">None</option>
          <option value="left">Left</option>
          <option value="right">Right</option>
          <option value="reference">Reference</option>
          <option value="between">Between</option>
        </select>
      </Row>
      {fill.mode === 'between' && (
        <Row label="Target">
          <select
            className={inputClass}
            value={fill.targetCurveId ?? ''}
            onChange={(e) =>
              updateCurve(instanceId, { fill: { ...fill, targetCurveId: e.target.value || undefined } })
            }
          >
            <option value="">Pick curve…</option>
            {trackCurves.map((c) => (
              <option key={c.instanceId} value={c.instanceId}>
                {c.displayName || c.curveName}
              </option>
            ))}
          </select>
        </Row>
      )}
      {fill.mode === 'reference' && (
        <Row label="Baseline">
          <input
            type="number"
            className={inputClass}
            value={fill.referenceValue ?? 0}
            onChange={(e) => updateCurve(instanceId, { fill: { ...fill, referenceValue: Number(e.target.value) } })}
          />
        </Row>
      )}
      <Row label="Fill opacity">
        <input
          type="range"
          min={5}
          max={100}
          value={Math.round((fill.opacity ?? 0.15) * 100)}
          onChange={(e) => updateCurve(instanceId, { fill: { ...fill, opacity: Number(e.target.value) / 100 } })}
        />
      </Row>
      <div className="flex gap-1">
        <button type="button" className="rounded-[6px] border border-red-900 px-2 py-1 text-[11px] text-red-300" onClick={() => removeCurve(instanceId)}>
          Remove curve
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
