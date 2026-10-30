import { useEffect, useState } from 'react'

import type { JobStatus } from '../api'
import type { SonicLabConfig, StcParamKey, StcParams } from '../types'

interface LocalSpec {
  label: string
  min: number
  max: number
  step: number
}

interface ParamSpec extends LocalSpec {
  key: StcParamKey
}

const FILTER: ParamSpec[] = [
  { key: 'filtLen', label: 'Filter length', min: 7, max: 257, step: 2 },
  { key: 'fLo', label: 'Band low (Hz)', min: 0, max: 24000, step: 100 },
  { key: 'fHi', label: 'Band high (Hz)', min: 1000, max: 25000, step: 1 },
]

/** One physical MSTC aperture drives both Figure 54 and Figure 55 products. */
const SHARED_LEVEL_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '3', label: '3' },
  { value: '5', label: '5' },
  { value: '7', label: '7' },
  { value: '9', label: '9' },
  { value: '11', label: '11' },
  { value: '13', label: 'Full' },
]

/** The selected NRSA is the physical receiver/transmitter position count. */
export function sharedLevels(nrsa: number): string {
  return String(nrsa)
}

/** Dropdown value → the Figure 54/55 NRSA aperture. */
export function parseSharedLevels(value: string): number {
  return Number(value)
}

const STC: ParamSpec[] = [
  { key: 'winUs', label: 'Integration window (µs)', min: 60, max: 1000, step: 1 },
  { key: 'gridSMin', label: 'Slowness min', min: 10, max: 900, step: 1 },
  { key: 'gridSMax', label: 'Slowness max', min: 100, max: 1000, step: 1 },
  { key: 'gridSStep', label: 'Slowness step', min: 0.5, max: 10, step: 0.5 },
  { key: 'gridTMin', label: 'Time min (µs)', min: 0, max: 3000, step: 20 },
  { key: 'gridTMax', label: 'Time max (µs)', min: 2000, max: 6000, step: 20 },
  { key: 'gridTStep', label: 'Time step (µs)', min: 20, max: 300, step: 2 },
  { key: 'sbW', label: 'Search band width', min: 200, max: 5000, step: 20 },
  { key: 'sbOff', label: 'Search band offset', min: 0, max: 2000, step: 10 },
  { key: 'sGateW', label: 'Slowness width', min: 2, max: 60, step: 1 },
  { key: 'cohThr', label: 'Semblance thr', min: 0, max: 1, step: 0.01 },
]

const TRACKING: ParamSpec[] = [
  { key: 'pMin', label: 'P lower', min: 20, max: 120, step: 1 },
  { key: 'pMax', label: 'P upper', min: 40, max: 400, step: 1 },
  { key: 'sMin', label: 'S lower', min: 40, max: 500, step: 1 },
  { key: 'sMax', label: 'S upper', min: 100, max: 1000, step: 5 },
  { key: 'mudDt', label: 'Mud DT (µs/ft)', min: 150, max: 250, step: 1 },
  { key: 't0Min', label: 'T0 min (µs)', min: -2000, max: 500, step: 50 },
  { key: 'vpvsMin', label: 'Vp/Vs lo', min: 1, max: 2, step: 0.1 },
  { key: 'vpvsMax', label: 'Vp/Vs hi', min: 2.5, max: 5, step: 0.1 },
  { key: 't0Max', label: 'T0 max (µs)', min: 500, max: 4000, step: 100 },
  { key: 'rtTol', label: 'R–T tol', min: 2, max: 30, step: 1 },
]

interface SonicControlPanelProps {
  params: StcParams
  onParam: (key: StcParamKey, value: number) => void
  /** The synchronized stack-levels choice: composes `nrsa` and `nshots`
   *  into one config update (the parent owns both). */
  onStackLevels: (value: number) => void
  gamma: number
  onGamma: (value: number) => void
  depthIndex: number
  nLevels: number
  currentDepth: number | null
  depthMin: number | null
  depthMax: number | null
  onDepthIndex: (index: number) => void
  onRun: () => void
  onReset: () => void
  running: boolean
  busy: boolean
  job: JobStatus | null
  stale: boolean
  config: SonicLabConfig
  onConfigChange: (patch: Partial<SonicLabConfig>) => void
  wellId: string | null
  nReceivers?: number
}

/**
 * Reference-page control rail: numbered parameter groups, every value paired
 * with a number field and a range slider. Only parameters the backend actually
 * consumes are exposed; display-only gamma stays local.
 */
export default function SonicControlPanel({
  params,
  onParam,
  onStackLevels,
  gamma,
  onGamma,
  depthIndex,
  nLevels,
  currentDepth,
  depthMin,
  depthMax,
  onDepthIndex,
  onRun,
  onReset,
  running,
  busy,
  job,
  stale,
  config,
  onConfigChange,
  wellId,
  nReceivers = 13,
}: SonicControlPanelProps) {
  const displayedLevels = sharedLevels(params.nrsa)
  const availableLevels = SHARED_LEVEL_OPTIONS.filter((option) => Number(option.value) <= nReceivers)

  const depthInput = (value: number) => {
    if (depthMin === null || depthMax === null || nLevels <= 1) return
    const fraction = (value - depthMin) / Math.max(1e-9, depthMax - depthMin)
    onDepthIndex(Math.max(0, Math.min(nLevels - 1, Math.round(fraction * (nLevels - 1)))))
  }

  const [depthText, setDepthText] = useState(currentDepth === null ? '' : currentDepth.toFixed(2))
  const [depthFocused, setDepthFocused] = useState(false)
  useEffect(() => {
    if (!depthFocused) setDepthText(currentDepth === null ? '' : currentDepth.toFixed(2))
  }, [currentDepth, depthFocused])

  return (
    <div className="space-y-3">
      <section className="rounded border border-slate-800 bg-[#0e1730] p-2">
        <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-500">
          <span>Depth</span>
          <span className="font-mono text-slate-400">
            {currentDepth?.toFixed(2) ?? '—'} m
          </span>
        </div>
        <input
          aria-label="Depth"
          type="range"
          className="w-full accent-sky-500"
          min={0}
          max={Math.max(0, nLevels - 1)}
          value={Math.min(depthIndex, Math.max(0, nLevels - 1))}
          disabled={nLevels <= 0}
          onChange={(event) => onDepthIndex(Number(event.target.value))}
        />
        <div className="mt-1 flex items-center justify-between gap-2">
          <input
            aria-label="Depth value"
            type="text"
            inputMode="decimal"
            className="h-7 w-24 rounded border border-slate-700 bg-[#111a33] px-1 text-right font-mono"
            value={depthText}
            disabled={currentDepth === null}
            onFocus={() => setDepthFocused(true)}
            onBlur={() => setDepthFocused(false)}
            onChange={(event) => {
              setDepthText(event.target.value)
              const next = Number(event.target.value)
              if (Number.isFinite(next)) depthInput(next)
            }}
          />
          <span className="text-[10px] text-slate-500">
            {depthIndex + 1}/{Math.max(0, nLevels)}
          </span>
        </div>
      </section>

      <section className="rounded border border-slate-800 bg-[#0e1730] p-2">
        <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">View</h3>
        <label className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
          <span>Depth window (m)</span>
          <select
            aria-label="Depth window"
            className="h-6 rounded border border-slate-700 bg-[#111a33] px-1 text-right font-mono text-[10px]"
            value={config.depthWindow ?? ''}
            onChange={(event) => {
              const value = event.target.value
              onConfigChange({ depthWindow: value === '' ? null : Number(value) })
            }}
          >
            <option value="">Full well</option>
            <option value="50">50 m</option>
            <option value="100">100 m</option>
            <option value="200">200 m</option>
            <option value="500">500 m</option>
          </select>
        </label>
      </section>

      <Group title="1 · Filter" fields={FILTER} params={params} onParam={onParam} />
      <section className="rounded border border-slate-800 bg-[#0e1730] p-2">
        <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">MSTC aperture</h3>
        <label className="block">
          <span className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
            <span className="truncate">Receiver / transmitter positions</span>
            <select
              aria-label="MSTC receiver / transmitter positions"
              className="h-6 w-16 rounded border border-slate-700 bg-[#111a33] px-1 text-right font-mono text-[10px]"
              value={displayedLevels}
              onChange={(event) => {
                const value = parseSharedLevels(event.target.value)
                onStackLevels(value)
              }}
            >
              {availableLevels.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </span>
        </label>
        <div className="mt-0.5 text-[10px] text-slate-500">
          R: one NRSA receiver subarray · T: one NRSA transmitter aperture
        </div>
      </section>
      <Group title="2 · STC processing" fields={STC} params={params} onParam={onParam} />
      <Group title="3 · Tracking" fields={TRACKING} params={params} onParam={onParam} />

      <section className="rounded border border-slate-800 bg-[#0e1730] p-2">
        <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">4 · Display</h3>
        <ParamRow
          field={{ label: 'Panel gamma', min: 0.5, max: 3, step: 0.1 }}
          value={gamma}
          onChange={onGamma}
        />
      </section>

      <section className="rounded border border-slate-800 bg-[#0e1730] p-2">
        <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Output</h3>
        <label className="flex items-center gap-2 text-slate-400">
          <input
            type="checkbox"
            className="accent-sky-500"
            checked={Boolean(config.writeCurves)}
            onChange={(event) => onConfigChange({ writeCurves: event.target.checked })}
          />
          Write curves to the project
        </label>
        {config.datasetId ? (
          <div className="mt-1 rounded border border-slate-800 bg-[#111a33] px-2 py-1 text-[10px] text-slate-400">
            Saved into this dataset · SONIC_LAB group
          </div>
        ) : (
          <>
            <input
              aria-label="Dataset name"
              className="mt-1 h-7 w-full rounded border border-slate-700 bg-[#111a33] px-2 text-[11px]"
              value={config.datasetName ?? ''}
              placeholder="Dataset name"
              onChange={(event) => onConfigChange({ datasetName: event.target.value })}
            />
            <div className="mt-0.5 text-[10px] text-slate-500">outputs grouped under SONIC_LAB</div>
          </>
        )}
        <div className="mt-1 truncate text-[10px] text-slate-500">
          {wellId ? `well ${wellId}` : 'no well assigned'}
        </div>
      </section>

      <section className="rounded border border-slate-800 bg-[#0e1730] p-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-500"
            onClick={onReset}
          >
            Reset defaults
          </button>
          <button
            type="button"
            className="rounded border border-sky-700 bg-sky-900/40 px-2 py-1 text-[10px] text-sky-200 hover:border-sky-500 disabled:opacity-40"
            disabled={running || busy}
            onClick={onRun}
          >
            Reprocess logs
          </button>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-slate-800">
          <div
            className="h-full bg-sky-500 transition-[width]"
            style={{ width: `${Math.round((job?.progress ?? 0) * 100)}%` }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-slate-500">
          <span>{job?.message || (stale ? 'parameters changed' : 'ready')}</span>
          <span>{job ? `${Math.round(job.progress * 100)}%` : ''}</span>
        </div>
      </section>
    </div>
  )
}

function Group({
  title,
  fields,
  params,
  onParam,
}: {
  title: string
  fields: ParamSpec[]
  params: StcParams
  onParam: (key: StcParamKey, value: number) => void
}) {
  return (
    <section className="rounded border border-slate-800 bg-[#0e1730] p-2">
      <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
      <div className="space-y-1.5">
        {fields.map((field) => (
          <ParamRow
            key={field.key}
            field={field}
            value={params[field.key]}
            onChange={(value) => onParam(field.key, value)}
          />
        ))}
      </div>
    </section>
  )
}

function ParamRow({
  field,
  value,
  onChange,
}: {
  field: LocalSpec
  value: number
  onChange: (value: number) => void
}) {
  const [text, setText] = useState(String(value))
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) {
      setText(String(value))
    }
  }, [focused, value])

  const commit = (raw: string) => {
    const next = Number(raw)
    if (!Number.isFinite(next)) return
    onChange(Math.max(field.min, Math.min(field.max, next)))
  }

  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span className="truncate">{field.label}</span>
        <input
          aria-label={field.label}
          type="text"
          inputMode="decimal"
          className="h-6 w-16 rounded border border-slate-700 bg-[#111a33] px-1 text-right font-mono text-[10px]"
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => {
            setText(event.target.value)
            commit(event.target.value)
          }}
        />
      </span>
    </label>
  )
}

export { FILTER, STC, TRACKING }
