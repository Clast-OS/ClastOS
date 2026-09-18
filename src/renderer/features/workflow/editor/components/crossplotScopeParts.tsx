import { Play, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { axisDefaults } from '../../../crossplot/components/panels/axisDefaults'
import { PanelSection } from '../../../crossplot/components/panels/PanelSection'
import { getAll as getCrossplotTemplates } from '../../../crossplot/templates'
import type { CrossplotColorBy } from '../../../crossplot/types'
import type {
  AxisInputKey,
  AxisPanelDefaults,
  AxisSearchKey,
  CrossplotConfigKey,
  CurveOption,
} from './crossplotScopeHelpers'
import {
  bestCurveMatch,
  colorByConfig,
  filteredCurves,
  formatAxisValue,
  PICKETT_AXIS_PANEL_DEFAULTS,
  positiveConfig,
  swapBooleanConfig,
  swapNumberConfig,
} from './crossplotScopeHelpers'

export function LaunchButton({ disabled, label, onLaunch }: { disabled: boolean; label: string; onLaunch: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onLaunch}
      className="flex w-full items-center justify-center gap-2 rounded-[6px] border border-blue-500/40 bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-500"
      title={disabled ? `Connect a scoped parent before launching ${label}` : `Open ${label}`}
    >
      <Play size={14} />
      Open {label}
    </button>
  )
}

export function AxesConfigurationSection({
  colorCurves,
  config,
  isPickettNode,
  onChange,
  xCurves,
  xAxisTerm,
  yCurves,
  yAxisTerm,
}: {
  colorCurves: CurveOption[]
  config: Record<string, unknown>
  isPickettNode: boolean
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void
  xCurves: CurveOption[]
  xAxisTerm: string
  yCurves: CurveOption[]
  yAxisTerm: string
}) {
  const colorBy = colorByConfig(config.colorBy)
  const colorAxisTerm = typeof config.colorAxisTerm === 'string' ? config.colorAxisTerm : ''
  const colorMin = typeof config.colorMin === 'number' || config.colorMin === null ? config.colorMin as number | null : null
  const colorMax = typeof config.colorMax === 'number' || config.colorMax === null ? config.colorMax as number | null : null
  const swapAxes = () => {
    onChange('xAxisTerm', yAxisTerm)
    onChange('yAxisTerm', xAxisTerm)
    swapBooleanConfig(config, onChange, 'xLog', 'yLog')
    swapBooleanConfig(config, onChange, 'xReversed', 'yReversed')
    swapNumberConfig(config, onChange, 'xMin', 'yMin')
    swapNumberConfig(config, onChange, 'xMax', 'yMax')
  }

  return (
    <PanelSection title="Axes Configuration">
      <div className="space-y-4">
        <button type="button" onClick={swapAxes} className="w-full rounded-[6px] border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800">Swap X/Y axes</button>
        <AxisInputPanel axis="x" config={config} curves={xCurves} forcedDefaults={isPickettNode ? PICKETT_AXIS_PANEL_DEFAULTS.x : null} value={xAxisTerm} onChange={onChange} />
        <div className="h-px bg-slate-800/70" />
        <AxisInputPanel axis="y" config={config} curves={yCurves} forcedDefaults={isPickettNode ? PICKETT_AXIS_PANEL_DEFAULTS.y : null} value={yAxisTerm} onChange={onChange} />
        <div className="h-px bg-slate-800/70" />
        <ColorAxisPanel
          colorBy={colorBy}
          colorMax={colorMax}
          colorMin={colorMin}
          curves={colorCurves}
          value={colorAxisTerm}
          onChange={onChange}
        />
      </div>
    </PanelSection>
  )
}

function AxisInputPanel({
  axis,
  config,
  curves,
  forcedDefaults,
  onChange,
  value,
}: {
  axis: AxisInputKey
  config: Record<string, unknown>
  curves: CurveOption[]
  forcedDefaults: AxisPanelDefaults | null
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void
  value: string
}) {
  const curve = bestCurveMatch(curves, value)
  const defaults = forcedDefaults ?? axisDefaults(axis, curve?.quantityType)
  const logKey = `${axis}Log` as CrossplotConfigKey
  const reversedKey = `${axis}Reversed` as CrossplotConfigKey
  const minKey = `${axis}Min` as CrossplotConfigKey
  const maxKey = `${axis}Max` as CrossplotConfigKey
  const log = forcedDefaults ? defaults.log : typeof config[logKey] === 'boolean' ? Boolean(config[logKey]) : defaults.log
  const reversed = forcedDefaults ? defaults.reversed : typeof config[reversedKey] === 'boolean' ? Boolean(config[reversedKey]) : defaults.reversed
  const min = forcedDefaults ? defaults.min : typeof config[minKey] === 'number' || config[minKey] === null ? config[minKey] as number | null : defaults.min
  const max = forcedDefaults ? defaults.max : typeof config[maxKey] === 'number' || config[maxKey] === null ? config[maxKey] as number | null : defaults.max
  const rangeLabel = `${formatAxisValue(min)} - ${formatAxisValue(max)}`
  const selectCurve = (next: CurveOption) => {
    const nextDefaults = forcedDefaults ?? axisDefaults(axis, next.quantityType)
    onChange(`${axis}AxisTerm` as CrossplotConfigKey, next.name)
    onChange(logKey, nextDefaults.log)
    onChange(reversedKey, nextDefaults.reversed)
    onChange(minKey, nextDefaults.min)
    onChange(maxKey, nextDefaults.max)
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-300">{axis.toUpperCase()}-Axis</span>
        <span className="font-mono text-[11px] text-slate-500">{rangeLabel}</span>
      </div>
      <AxisSearchInput axis={axis} curves={curves} value={value} onChange={(next) => onChange(`${axis}AxisTerm` as CrossplotConfigKey, next)} onSelect={selectCurve} />
      <div className="grid grid-cols-[auto_1fr] items-center gap-2">
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <label className="flex cursor-pointer items-center gap-1.5 hover:text-slate-300">
            <input type="checkbox" checked={log} onChange={(event) => onChange(logKey, event.target.checked)} className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950" />
            Log
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 hover:text-slate-300">
            <input type="checkbox" checked={reversed} onChange={(event) => onChange(reversedKey, event.target.checked)} className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950" />
            Reverse
          </label>
        </div>
        <div className="flex items-center justify-end gap-2">
          <AxisNumberInput ariaLabel={`${axis.toUpperCase()} minimum`} value={min} onChange={(next) => onChange(minKey, next)} />
          <span className="text-xs text-slate-600">to</span>
          <AxisNumberInput ariaLabel={`${axis.toUpperCase()} maximum`} value={max} onChange={(next) => onChange(maxKey, next)} />
        </div>
      </div>
    </div>
  )
}

function AxisSearchInput({
  axis,
  curves,
  onChange,
  onSelect,
  value,
}: {
  axis: AxisSearchKey
  curves: CurveOption[]
  onChange: (value: string) => void
  onSelect?: (curve: CurveOption) => void
  value: string
}) {
  const [open, setOpen] = useState(false)
  const suggestions = useMemo(() => filteredCurves(curves, value), [curves, value])

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-[6px] border border-slate-700 bg-black px-2 py-2 focus-within:border-blue-500">
        <Search size={14} className="shrink-0 text-slate-500" />
        <input
          aria-label={`${axis.toUpperCase()}-Axis curve search`}
          className="w-full bg-transparent font-mono text-sm font-semibold text-slate-100 outline-none placeholder:text-slate-600"
          disabled={curves.length === 0}
          placeholder={curves.length === 0 ? 'No curves available' : 'Search curve...'}
          value={value}
          onBlur={() => setOpen(false)}
          onChange={(event) => {
            onChange(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
        />
      </div>
      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-44 overflow-y-auto rounded-[6px] border border-slate-700 bg-slate-950 shadow-2xl">
          {suggestions.map((curve) => (
            <button
              key={curve.id}
              type="button"
              className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left hover:bg-slate-800"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                if (onSelect) onSelect(curve)
                else onChange(curve.name)
                setOpen(false)
              }}
            >
              <span className="font-mono text-xs font-semibold text-slate-100">{curve.name}</span>
              {curve.meta && <span className="truncate text-[10px] text-slate-500">{curve.meta}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ColorAxisPanel({
  colorBy,
  colorMax,
  colorMin,
  curves,
  onChange,
  value,
}: {
  colorBy: CrossplotColorBy
  colorMax: number | null
  colorMin: number | null
  curves: CurveOption[]
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void
  value: string
}) {
  return (
    <div className="grid gap-2">
      <label className="flex justify-between text-xs font-semibold text-slate-300">
        Color By
        <span className="font-mono text-[10px] text-slate-500">Z</span>
      </label>
      <select
        className="w-full rounded-[6px] border border-slate-700 bg-[#13161E] px-2 py-1.5 text-xs text-slate-300 outline-none focus:border-slate-500"
        value={colorBy}
        onChange={(event) => onChange('colorBy', event.target.value)}
      >
        <option value="depth">Depth</option>
        <option value="curve">Curve Value</option>
        <option value="well">Well</option>
        <option value="quality">Quality Flag</option>
      </select>
      {colorBy === 'curve' && (
        <div className="grid gap-2">
          <AxisSearchInput axis="z" curves={curves} value={value} onChange={(next) => onChange('colorAxisTerm', next)} />
          <div className="flex items-center gap-2 text-[10px] text-slate-400">
            <AxisNumberInput ariaLabel="Color minimum" value={colorMin} onChange={(next) => onChange('colorMin', next)} />
            <span>to</span>
            <AxisNumberInput ariaLabel="Color maximum" value={colorMax} onChange={(next) => onChange('colorMax', next)} />
          </div>
        </div>
      )}
    </div>
  )
}

export function ReferenceLinesSection({
  config,
  onChange,
}: {
  config: Record<string, unknown>
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void
}) {
  const showMineralLines = config.showMineralLines !== false
  const previewLines = Array.from(new Map(getCrossplotTemplates().flatMap((template) => template.referenceLines).map((line) => [line.name, line])).values())
  return (
    <PanelSection title="Reference Lines">
      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={showMineralLines}
            onChange={(event) => onChange('showMineralLines', event.target.checked)}
            className="mt-0.5 h-3 w-3 rounded-sm border border-slate-600 bg-slate-950 checked:bg-purple-500 checked:border-purple-500"
          />
          <div className="flex flex-col gap-1">
            <span>Mineral lines (auto)</span>
            <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
              {previewLines.map((line) => (
                <span key={line.name} className="flex items-center gap-1">
                  <span className="h-1 w-3 rounded-sm" style={{ backgroundColor: line.color }} />
                  {line.name}
                </span>
              ))}
            </div>
          </div>
        </label>
        <label className="flex cursor-not-allowed items-center gap-2 text-xs text-slate-400 opacity-50 grayscale">
          <input type="checkbox" disabled className="h-3 w-3 rounded-sm border border-slate-600 bg-slate-950" /> Fluid lines (Phase 2)
        </label>
      </div>
    </PanelSection>
  )
}

export function PickettLinesSection({
  config,
  onChange,
}: {
  config: Record<string, unknown>
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void
}) {
  const enabled = config.pickettEnabled !== false
  const rw = positiveConfig(config.pickettRw, 0.1)
  const a = positiveConfig(config.pickettA, 1)
  const m = positiveConfig(config.pickettM, 2)
  const n = positiveConfig(config.pickettN, 2)
  return (
    <PanelSection title="Pickett Lines">
      <div className="space-y-3">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onChange('pickettEnabled', event.target.checked)}
            className="h-3 w-3 rounded-sm border border-slate-600 bg-slate-950 checked:bg-amber-500 checked:border-amber-500"
          />
          Water saturation lines
        </label>
        <div className="grid grid-cols-2 gap-2">
          <ArchieNumberInput label="Rw" value={rw} onChange={(value) => onChange('pickettRw', value)} />
          <ArchieNumberInput label="a" value={a} onChange={(value) => onChange('pickettA', value)} />
          <ArchieNumberInput label="m" value={m} onChange={(value) => onChange('pickettM', value)} />
          <ArchieNumberInput label="n" value={n} onChange={(value) => onChange('pickettN', value)} />
        </div>
      </div>
    </PanelSection>
  )
}

function ArchieNumberInput({ label, onChange, value }: { label: string; onChange: (value: number | null) => void; value: number }) {
  return (
    <label className="grid gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
      {label}
      <input
        aria-label={`Pickett ${label}`}
        className="w-full rounded-[6px] border border-slate-700 bg-slate-950 px-2 py-1.5 text-center font-mono text-xs text-slate-200 outline-none focus:border-amber-500"
        min="0.000001"
        step="0.01"
        type="number"
        value={value}
        onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
      />
    </label>
  )
}

function AxisNumberInput({ ariaLabel, onChange, value }: { ariaLabel: string; onChange: (value: number | null) => void; value: number | null }) {
  return (
    <input
      aria-label={ariaLabel}
      className="w-16 rounded-[6px] border border-slate-700 bg-slate-950 px-1.5 py-1 text-center font-mono text-xs text-slate-200 outline-none focus:border-blue-500"
      placeholder="auto"
      step="0.01"
      type="number"
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
    />
  )
}
