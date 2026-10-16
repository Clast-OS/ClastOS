/**
 * Properties panel for the Depth Alignment view: the curve pair summary, the
 * tie-point list, the DTW settings, and the save destination.
 */
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { DEFAULT_DTW_SETTINGS, DEFAULT_OUTPUT_DATASET } from './types'
import type { DepthAlignConfig, DepthAlignDtwSettings, DepthAlignCurveRef } from './types'
import type { PlotPropertiesProps } from '../types'

function curveSummary(label: string, curve: DepthAlignCurveRef | null | undefined) {
  return (
    <div className="space-y-0.5">
      <p className="text-[10px] uppercase tracking-widest text-slate-500">{label}</p>
      {curve ? (
        <p className="text-[11px] text-text-primary">
          {curve.curveName}
          <span className="text-text-muted">{curve.unit ? ` · ${curve.unit}` : ''} · {curve.wellName}</span>
        </p>
      ) : (
        <p className="text-[11px] text-text-muted">Not selected — pick a curve in the view toolbar.</p>
      )}
    </div>
  )
}

export default function DepthAlignProperties({ config, onConfigChange }: PlotPropertiesProps) {
  const [tab, setTab] = useState<'alignment' | 'dtw'>('alignment')
  const activeConfig = config as DepthAlignConfig
  const anchors = activeConfig.anchors ?? []
  const dtwSettings = { ...DEFAULT_DTW_SETTINGS, ...(activeConfig.dtw ?? {}) }
  const targetName = activeConfig.target?.curveName ?? 'TARGET'
  const patch = (changes: Partial<DepthAlignConfig>) => onConfigChange({ ...activeConfig, ...changes })
  const patchDtw = (partial: Partial<DepthAlignDtwSettings>) => {
    patch({ dtw: { ...dtwSettings, ...partial } })
  }
  const numberField = (label: string, key: keyof DepthAlignDtwSettings, min?: number, step?: number) => (
    <label className="block space-y-1 text-[11px] text-slate-300">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        step={step}
        className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-1.5 text-xs text-text-primary outline-none"
        value={dtwSettings[key] ?? ''}
        onChange={(event) => {
          const value = Number(event.target.value)
          if (Number.isFinite(value)) patchDtw({ [key]: value } as Partial<DepthAlignDtwSettings>)
        }}
      />
    </label>
  )

  return (
    <div className="space-y-4 p-3">
      <div className="flex items-center gap-2">
        <p className="text-xs uppercase tracking-widest text-slate-500">Depth Alignment</p>
        <button
          type="button"
          onClick={() => setTab('alignment')}
          className={`rounded-[6px] border px-2 py-0.5 text-[10px] ${tab === 'alignment' ? 'border-accentColor bg-[#252D3A]' : 'border-borderColor'}`}
        >
          Alignment
        </button>
        <button
          type="button"
          onClick={() => setTab('dtw')}
          className={`rounded-[6px] border px-2 py-0.5 text-[10px] ${tab === 'dtw' ? 'border-accentColor bg-[#252D3A]' : 'border-borderColor'}`}
        >
          DTW
        </button>
      </div>

      {tab === 'alignment' ? (
        <>
          <div className="space-y-2 rounded-[6px] border border-borderColor bg-base p-2">
            {curveSummary('Reference', activeConfig.reference)}
            {curveSummary('Target', activeConfig.target)}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-widest text-slate-500">Tie points ({anchors.length})</p>
              {anchors.length > 0 && (
                <button
                  type="button"
                  onClick={() => patch({ anchors: [] })}
                  className="text-[10px] text-text-muted hover:text-text-primary"
                >
                  Clear all
                </button>
              )}
            </div>
            {anchors.length === 0 ? (
              <p className="text-[11px] text-text-muted">No tie points yet.</p>
            ) : (
              <ul className="max-h-56 space-y-1 overflow-auto">
                {anchors.map((anchor) => (
                  <li key={anchor.id} className="flex items-center justify-between rounded-[6px] border border-borderColor px-2 py-1 text-[11px] text-text-secondary">
                    <span>
                      {anchor.refDepth.toFixed(2)} → {anchor.tgtDepth.toFixed(2)}
                      <span className="text-text-muted"> (Δ {(anchor.tgtDepth - anchor.refDepth).toFixed(2)})</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete tie point ${anchor.refDepth.toFixed(2)}`}
                      onClick={() => patch({ anchors: anchors.filter((item) => item.id !== anchor.id) })}
                      className="text-text-muted hover:text-red-400"
                    >
                      <Trash2 size={11} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-widest text-slate-500">Save destination</p>
            <label className="block space-y-1 text-[11px] text-slate-300">
              <span>Curve name</span>
              <input
                className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-1.5 text-xs text-text-primary outline-none"
                placeholder={`${targetName}_ALIGNED`}
                value={activeConfig.outputCurveName ?? ''}
                onChange={(event) => patch({ outputCurveName: event.target.value || null })}
              />
            </label>
            <label className="block space-y-1 text-[11px] text-slate-300">
              <span>Dataset</span>
              <input
                className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-1.5 text-xs text-text-primary outline-none"
                placeholder={DEFAULT_OUTPUT_DATASET}
                value={activeConfig.outputDatasetName ?? ''}
                onChange={(event) => patch({ outputDatasetName: event.target.value || null })}
              />
            </label>
            <label className="block space-y-1 text-[11px] text-slate-300">
              <span>When a curve with this name exists</span>
              <select
                className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-1.5 text-xs text-text-primary outline-none"
                value={activeConfig.onConflict ?? 'overwrite'}
                onChange={(event) => patch({ onConflict: event.target.value as 'overwrite' | 'version' })}
              >
                <option value="overwrite">Replace it (previous version kept in history)</option>
                <option value="version">Keep both (new name suffix)</option>
              </select>
            </label>
          </div>
        </>
      ) : (
        <div className="space-y-2 rounded-[6px] border border-borderColor bg-base p-2">
          {numberField('Reference prominence', 'refProminence', 0, 0.01)}
          {numberField('Reference spacing', 'refSpacing', 1, 1)}
          {numberField('Target prominence', 'tgtProminence', 0, 0.01)}
          {numberField('Target spacing', 'tgtSpacing', 1, 1)}
          {numberField('Cross-correlation window (windowSize)', 'windowSize', 1, 1)}
          {numberField('Maximum shift (depth units)', 'maxShift', 0, 1)}
          {numberField('Maximum stretch (ratio)', 'maxStretch', 0.5, 0.1)}
          {numberField('Minimum match shift', 'minShift', 0, 0.1)}
          <p className="text-[10px] text-text-muted">
            AUTO-DTW uses these values whenever it runs. Defaults are tuned for typical GR curves.
          </p>
        </div>
      )}
    </div>
  )
}
