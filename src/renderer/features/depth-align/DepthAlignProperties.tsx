/**
 * Properties panel for the Depth Alignment view: the curve pair summary, the
 * DTW settings, the Optimized-DTW search settings, and the save destination.
 * Tie points stay on the canvas and are deliberately not listed here; the
 * Optimized-DTW tab mirrors the DTW tab one-to-one.
 */
import { useState } from 'react'
import { DEFAULT_DTW_SETTINGS, DEFAULT_DTW_OPTIMIZE_SETTINGS, DEFAULT_OUTPUT_DATASET } from './types'
import type { DepthAlignConfig, DepthAlignDtwSettings, DepthAlignDtwOptimizeSettings, DepthAlignCurveRef } from './types'
import type { PlotPropertiesProps } from '../types'

type Tab = 'alignment' | 'dtw' | 'optimize'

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
  const [tab, setTab] = useState<Tab>('alignment')
  const activeConfig = config as DepthAlignConfig
  const dtwSettings = { ...DEFAULT_DTW_SETTINGS, ...(activeConfig.dtw ?? {}) }
  const optimizeSettings = { ...DEFAULT_DTW_OPTIMIZE_SETTINGS, ...(activeConfig.dtwOptimize ?? {}) }
  const targetName = activeConfig.target?.curveName ?? 'TARGET'
  const patch = (changes: Partial<DepthAlignConfig>) => onConfigChange({ ...activeConfig, ...changes })
  const patchDtw = (partial: Partial<DepthAlignDtwSettings>) => {
    patch({ dtw: { ...dtwSettings, ...partial } })
  }
  const patchOptimize = (partial: Partial<DepthAlignDtwOptimizeSettings>) => {
    patch({ dtwOptimize: { ...optimizeSettings, ...partial } })
  }
  const tabButton = (value: Tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(value)}
      className={`rounded-[6px] border px-2 py-0.5 text-[10px] ${tab === value ? 'border-accentColor bg-[#252D3A]' : 'border-borderColor'}`}
    >
      {label}
    </button>
  )
  const numberField = (
    label: string,
    settings: Record<string, number | undefined>,
    onPatch: (partial: Record<string, number>) => void,
    key: string,
    min?: number,
    step?: number,
  ) => (
    <label className="block space-y-1 text-[11px] text-slate-300">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        step={step}
        className="w-full rounded-[6px] border border-borderColor bg-base px-2 py-1.5 text-xs text-text-primary outline-none"
        value={settings[key] ?? ''}
        onChange={(event) => {
          const value = Number(event.target.value)
          if (Number.isFinite(value)) onPatch({ [key]: value })
        }}
      />
    </label>
  )
  const dtwField = (label: string, key: keyof DepthAlignDtwSettings, min?: number, step?: number) =>
    numberField(label, dtwSettings, (partial) => patchDtw(partial as Partial<DepthAlignDtwSettings>), key, min, step)
  const optimizeField = (label: string, key: keyof DepthAlignDtwOptimizeSettings, min?: number, step?: number) =>
    numberField(label, optimizeSettings, (partial) => patchOptimize(partial as Partial<DepthAlignDtwOptimizeSettings>), key, min, step)

  return (
    <div className="space-y-4 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs uppercase tracking-widest text-slate-500">Depth Alignment</p>
        {tabButton('alignment', 'Alignment')}
        {tabButton('dtw', 'DTW')}
        {tabButton('optimize', 'Optimized-DTW')}
      </div>

      {tab === 'alignment' && (
        <>
          <div className="space-y-2 rounded-[6px] border border-borderColor bg-base p-2">
            {curveSummary('Reference', activeConfig.reference)}
            {curveSummary('Target', activeConfig.target)}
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
      )}

      {tab === 'dtw' && (
        <div className="space-y-2 rounded-[6px] border border-borderColor bg-base p-2">
          {dtwField('Reference prominence', 'refProminence', 0, 0.01)}
          {dtwField('Reference spacing', 'refSpacing', 1, 1)}
          {dtwField('Target prominence', 'tgtProminence', 0, 0.01)}
          {dtwField('Target spacing', 'tgtSpacing', 1, 1)}
          {dtwField('Cross-correlation window (windowSize)', 'windowSize', 1, 1)}
          {dtwField('Maximum shift (depth units)', 'maxShift', 0, 1)}
          {dtwField('Maximum stretch (ratio)', 'maxStretch', 0.5, 0.1)}
          {dtwField('Minimum match shift', 'minShift', 0, 0.1)}
          <p className="text-[10px] text-text-muted">
            AUTO-DTW uses these values whenever it runs. Prominence is z-normalized; spacing and minimum match shift are depth units (converted to samples from each curve's sampling step). Defaults are tuned for typical GR curves.
          </p>
        </div>
      )}

      {tab === 'optimize' && (
        <div className="space-y-2 rounded-[6px] border border-borderColor bg-base p-2">
          {optimizeField('Interval depth length (0 = whole interval)', 'intervalLength', 0, 10)}
          {optimizeField('Interval overlap (fraction)', 'intervalOverlap', 0, 0.05)}
          {optimizeField('Prominence range min', 'prominenceMin', 0, 0.01)}
          {optimizeField('Prominence range max', 'prominenceMax', 0, 0.01)}
          {optimizeField('Prominence candidates', 'prominenceSteps', 1, 1)}
          {optimizeField('Spacing range min', 'spacingMin', 1, 1)}
          {optimizeField('Spacing range max', 'spacingMax', 1, 1)}
          {optimizeField('Spacing candidates', 'spacingSteps', 1, 1)}
          {optimizeField('Window range min', 'windowMin', 1, 1)}
          {optimizeField('Window range max', 'windowMax', 1, 1)}
          {optimizeField('Window candidates', 'windowSteps', 1, 1)}
          {optimizeField('Max shift range min', 'maxShiftMin', 1, 1)}
          {optimizeField('Max shift range max', 'maxShiftMax', 1, 1)}
          {optimizeField('Max shift candidates', 'maxShiftSteps', 1, 1)}
          {optimizeField('Maximum stretch merged anchors', 'maxStretch', 0.5, 0.1)}
          <p className="text-[10px] text-text-muted">
            Optimized-DTW sweeps these ranges per interval and keeps the parameter set with the best depth alignment — no manual tuning needed before Review anchors. Prominence and spacing (depth units) search applies to both curves.
          </p>
        </div>
      )}
    </div>
  )
}
