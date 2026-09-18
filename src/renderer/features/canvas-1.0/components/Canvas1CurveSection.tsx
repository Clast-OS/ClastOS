import { getCurvePreset, CURVE_PRESETS } from '../render/presets';
import { useCanvas1Store } from '../store/canvas1Store';

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-slate-300">
      <span className="text-slate-400">{label}</span>
      {children}
    </label>
  );
}

export const inputClass =
  'w-28 rounded-[6px] border border-elevated bg-base px-2 py-1 text-xs text-white';

export function CurveSection({ trackId, instanceId, shading }: { trackId: string; instanceId: string; shading: boolean }) {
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

