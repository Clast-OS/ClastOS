import { Play, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { buildDatasetPanelRows } from '../../../crossplot/buildDatasetPanelRows'
import { axisDefaults } from '../../../crossplot/components/panels/axisDefaults'
import { PanelSection } from '../../../crossplot/components/panels/PanelSection'
import { getAll as getCrossplotTemplates } from '../../../crossplot/templates'
import type { CrossplotAxisConfig, CrossplotColorBy, CrossplotConfig } from '../../../crossplot/types'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import type { Curve, Dataset, Well } from '../../../project-browser/types'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { getWorkflowCrossplotAxisRows, getWorkflowCrossplotRows, getWorkflowCrossplotScope, hasWorkflowCrossplotLaunchInputs } from '../workflowCrossplot'
import type { AnnotatedZone, ResolvedScopeRow } from '../contracts/scopeV1'
import { WORKFLOW_PICKETT_NODE_TYPE } from '../nodes/pickett'
import { EntityPanel } from './EntityPanel'
import { IntervalSelector } from './IntervalSelector'

interface Props {
  workflowId: string
  nodeId: string
}

type AxisInputKey = 'x' | 'y'
type AxisSearchKey = AxisInputKey | 'z'
type CurveOption = { id: string; name: string; meta?: string; quantityType?: string | null }
type CrossplotConfigKey =
  | 'xAxisTerm'
  | 'yAxisTerm'
  | 'colorAxisTerm'
  | 'xLog'
  | 'yLog'
  | 'xReversed'
  | 'yReversed'
  | 'xMin'
  | 'xMax'
  | 'yMin'
  | 'yMax'
  | 'colorBy'
  | 'colorMin'
  | 'colorMax'
  | 'showMineralLines'
  | 'pickettEnabled'
  | 'pickettRw'
  | 'pickettA'
  | 'pickettM'
  | 'pickettN'
  | 'selectedWellIds'
  | 'selectedDatasetIds'
type AxisPanelDefaults = { log: boolean; max: number | null; min: number | null; reversed: boolean }
const PICKETT_AXIS_PANEL_DEFAULTS: Record<AxisInputKey, AxisPanelDefaults> = {
  x: { log: true, min: 0.2, max: 2000, reversed: false },
  y: { log: true, min: 0.01, max: 1, reversed: false },
}

export function CrossplotScopePanel({ workflowId, nodeId }: Props) {
  const workflow = useWorkflowStore((state) => state.getWorkflow(workflowId))
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig)
  const wells = useProjectStore((state) => state.wells)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  const isPickettNode = node?.type === WORKFLOW_PICKETT_NODE_TYPE
  const plotName = isPickettNode ? 'Pickett Plot' : 'Crossplot'
  const scope = useMemo(() => getWorkflowCrossplotScope(workflow, nodeId), [nodeId, workflow])
  const hasLaunchInputs = useMemo(() => hasWorkflowCrossplotLaunchInputs(workflow, nodeId), [nodeId, workflow])
  const rows = useMemo(() => getWorkflowCrossplotRows(workflow, nodeId).filter(isResolvedRow), [nodeId, workflow])
  const xAxisRows = useMemo(() => getWorkflowCrossplotAxisRows(workflow, nodeId, 'x').filter(isResolvedRow), [nodeId, workflow])
  const yAxisRows = useMemo(() => getWorkflowCrossplotAxisRows(workflow, nodeId, 'y').filter(isResolvedRow), [nodeId, workflow])
  const panelWells = useMemo(() => crossplotPanelWells(wells, rows), [rows, wells])
  const allDatasetIds = useMemo(() => uniqueStrings(panelWells.flatMap((well) => well.datasets.map((dataset) => dataset.id))), [panelWells])
  const allWellIds = useMemo(() => uniqueStrings(panelWells.map((well) => well.well_id)), [panelWells])
  const selectedDatasetIds = stringArrayConfig(node?.config.selectedDatasetIds, allDatasetIds)
  const selectedWellIds = stringArrayConfig(node?.config.selectedWellIds, allWellIds)
  const allCurveRows = useMemo(() => curvePanelRows(rows, panelWells, allWellIds, allDatasetIds), [allDatasetIds, allWellIds, rows, panelWells])
  const curveRows = useMemo(() => curvePanelRows(rows, panelWells, selectedWellIds, selectedDatasetIds), [rows, panelWells, selectedDatasetIds, selectedWellIds])
  const axisCurveRows = curveRows.length > 0 ? curveRows : allCurveRows
  const xAxisCurveRows = useMemo(() => curveOptionsForRows(xAxisRows), [xAxisRows])
  const yAxisCurveRows = useMemo(() => curveOptionsForRows(yAxisRows), [yAxisRows])
  const zoneRows = useMemo(() => zonePanelRows(rows), [rows])
  const wellNamesMap = useMemo(() => Object.fromEntries(panelWells.map((well) => [well.well_id, well.well_name])), [panelWells])
  const xAxisTerm = typeof node?.config.xAxisTerm === 'string' ? node.config.xAxisTerm : ''
  const yAxisTerm = typeof node?.config.yAxisTerm === 'string' ? node.config.yAxisTerm : ''
  const xAxisCurves = xAxisCurveRows.length > 0 ? xAxisCurveRows : axisCurveRows
  const yAxisCurves = yAxisCurveRows.length > 0 ? yAxisCurveRows : axisCurveRows
  const xAxisValue = axisInputValue(xAxisTerm, xAxisCurveRows)
  const yAxisValue = axisInputValue(yAxisTerm, yAxisCurveRows)
  const matchChart = useMemo(() => panelMatchChart(node?.config ?? {}, allCurveRows, xAxisTerm, yAxisTerm), [allCurveRows, node?.config, xAxisTerm, yAxisTerm])
  const panelRows = useMemo(
    () => buildDatasetPanelRows(panelWells, matchChart, new Set(selectedWellIds), new Set(selectedDatasetIds)),
    [matchChart, panelWells, selectedDatasetIds, selectedWellIds],
  )
  const datasetRowsById = useMemo(() => new Map(panelRows.datasetRows.map((row) => [row.id, row])), [panelRows.datasetRows])
  const selectedDatasetRowIds = useMemo(
    () => panelRows.datasetRows.filter((row) => row.datasetIds.some((datasetId) => selectedDatasetIds.includes(datasetId))).map((row) => row.id),
    [panelRows.datasetRows, selectedDatasetIds],
  )
  const updateConfig = (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => {
    const latestNode = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)
    if (!latestNode) return
    updateNodeConfig(workflowId, nodeId, { ...latestNode.config, [key]: value })
  }
  const toggleSelection = (key: 'selectedDatasetIds' | 'selectedWellIds', selected: string[], id: string) => {
    updateConfig(key, selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  }
  const toggleDatasetRow = (id: string) => {
    const row = datasetRowsById.get(id)
    if (!row) return
    const rowSelected = row.datasetIds.some((datasetId) => selectedDatasetIds.includes(datasetId))
    updateConfig(
      'selectedDatasetIds',
      rowSelected
        ? selectedDatasetIds.filter((datasetId) => !row.datasetIds.includes(datasetId))
        : uniqueStrings([...selectedDatasetIds, ...row.datasetIds]),
    )
  }
  const launchCrossplot = () => {
    void runWorkflow(workflowId, nodeId).catch(() => undefined)
  }

  if (!scope && rows.length === 0) {
    return (
      <div className="flex flex-col gap-4 p-1">
        <p className="sticky top-0 z-10 bg-slate-900/95 px-1 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">{plotName} Scope</p>
        <LaunchButton disabled={!hasLaunchInputs} label={plotName} onLaunch={launchCrossplot} />
        <div className="rounded-[6px] border border-dashed border-slate-700 p-3 text-center">
          <p className="text-[10px] italic text-slate-500">Connect X and Y curve inputs, or connect a Scope to configure datasets and axes.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 overflow-x-hidden overflow-y-auto p-1">
      <div className="flex flex-col gap-2">
        <p className="sticky top-0 z-10 bg-slate-900/95 px-1 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">{plotName} Scope</p>
        <div className="rounded-[6px] border border-slate-800 bg-slate-900/40 p-2">
          <p className="text-[10px] text-slate-400">{scope?.summary || `${panelRows.wellRows.length} wells · ${curveRows.length} curves`}</p>
          {scope?.requirement && <p className="mt-1 text-[9px] uppercase tracking-wide text-blue-400">{scope.requirement.value}</p>}
        </div>
        <LaunchButton disabled={false} label={plotName} onLaunch={launchCrossplot} />
      </div>
      <div className="overflow-hidden rounded-[6px] border border-slate-800 bg-[#13161E]">
        <PanelSection title="Datasets">
          <div className="space-y-3">
            <EntityPanel
              label="Wells"
              rows={panelRows.wellRows}
              selected={selectedWellIds}
              matchingIds={panelRows.matchingWellIds}
              onToggle={(id) => toggleSelection('selectedWellIds', selectedWellIds, id)}
              onSelectAll={(ids) => updateConfig('selectedWellIds', ids)}
              onClearAll={() => updateConfig('selectedWellIds', [])}
            />
            <EntityPanel
              label="Datasets"
              rows={panelRows.datasetRows}
              selected={selectedDatasetRowIds}
              matchingIds={panelRows.matchingDatasetIds}
              onToggle={toggleDatasetRow}
              onSelectAll={(ids) => updateConfig('selectedDatasetIds', datasetIdsForRows(panelRows.datasetRows, ids))}
              onClearAll={() => updateConfig('selectedDatasetIds', [])}
            />
            <IntervalSelector selection={scope?.selection.interval ?? { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] }} zones={zoneRows} onUpdate={() => undefined} wellNames={wellNamesMap} selectedWellIds={selectedWellIds} />
          </div>
        </PanelSection>
        <AxesConfigurationSection
          config={node?.config ?? {}}
          colorCurves={axisCurveRows}
          isPickettNode={isPickettNode}
          xCurves={xAxisCurves}
          xAxisTerm={xAxisValue}
          yCurves={yAxisCurves}
          yAxisTerm={yAxisValue}
          onChange={updateConfig}
        />
        {isPickettNode && <PickettLinesSection config={node?.config ?? {}} onChange={updateConfig} />}
        {!isPickettNode && <ReferenceLinesSection config={node?.config ?? {}} onChange={updateConfig} />}
      </div>
    </div>
  )
}

function LaunchButton({ disabled, label, onLaunch }: { disabled: boolean; label: string; onLaunch: () => void }) {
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

function AxesConfigurationSection({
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

function ReferenceLinesSection({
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

function PickettLinesSection({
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

function curvePanelRows(rows: ResolvedScopeRow[], wells: Well[], selectedWellIds: string[], selectedDatasetIds: string[]) {
  const projectRows = wells.flatMap((well) => well.datasets.flatMap((dataset) => dataset.curves.map((curve) => ({
    curve,
    dataset,
    well,
  }))))
    .filter(({ dataset, well }) => selectedWellIds.includes(well.well_id) && selectedDatasetIds.includes(dataset.id))
    .map(({ curve, dataset, well }) => curveOption(curve, dataset, well))
  if (projectRows.length > 0) return uniqueCurveOptions(projectRows)
  return uniqueCurveOptions(rows
    .filter((row) => selectedWellIds.includes(row.well_id) && selectedDatasetIds.includes(row.dataset_id))
    .map((row) => ({
      id: row.curve_id,
      name: row.curve_name,
      satisfies: true,
      meta: [row.measurement ?? row.standard_mnemonic ?? undefined, row.well_name, row.dataset_name].filter(Boolean).join(' / '),
      quantityType: row.measurement ?? row.requirement?.value ?? null,
    })))
}

function curveOptionsForRows(rows: ResolvedScopeRow[]) {
  return uniqueCurveOptions(rows.map((row) => ({
    id: row.curve_id,
    name: row.curve_name,
    meta: [row.measurement ?? row.standard_mnemonic ?? undefined, row.well_name, row.dataset_name].filter(Boolean).join(' / '),
    quantityType: row.measurement ?? row.requirement?.value ?? null,
  })))
}

function axisInputValue(configTerm: string, connectedCurves: CurveOption[]) {
  if (connectedCurves.length === 0) return configTerm
  if (connectedCurves.length === 1) return connectedCurves[0].name
  return bestCurveMatch(connectedCurves, configTerm) ? configTerm : ''
}

function zonePanelRows(rows: ResolvedScopeRow[]): AnnotatedZone[] {
  return rows.flatMap((row) => row.zones.map((zone) => ({
    zone_id: zone.zone_id,
    zone_name: zone.zone_name,
    top_md: zone.top_md,
    base_md: zone.base_md,
    zonation_dataset_id: row.dataset_id,
    zonation_dataset_name: row.dataset_name,
    well_id: row.well_id,
    satisfies_requirement: true,
    overlapping_curve_ids: [row.curve_id],
  })))
}

function crossplotPanelWells(wells: Well[], rows: ResolvedScopeRow[]) {
  const scopedWellIds = new Set(rows.map((row) => row.well_id).filter(Boolean))
  const scopedDatasetIds = new Set(rows.map((row) => row.dataset_id).filter(Boolean))
  const projectEntries: [string, Well][] = wells
    .filter((well) => scopedWellIds.has(well.well_id))
    .map((well): [string, Well] => [well.well_id, {
      ...well,
      datasets: well.datasets.filter((dataset) => scopedDatasetIds.has(dataset.id)),
    }])
    .filter((entry): entry is [string, Well] => entry[1].datasets.length > 0)
  const byWell = new Map(projectEntries)
  rows.forEach((row) => {
    const well: Well = byWell.get(row.well_id) ?? { well_id: row.well_id, well_name: row.well_name || row.well_id, datasets: [] }
    let dataset = well.datasets.find((item) => item.id === row.dataset_id)
    if (!dataset) {
      dataset = { id: row.dataset_id, name: row.dataset_name || row.dataset_id, dataset_type: row.dataset_type || 'workflow', curves: [] }
      well.datasets.push(dataset)
    }
    if (!dataset.curves.some((curve) => curve.curve_id === row.curve_id)) {
      dataset.curves.push({
        curve_id: row.curve_id,
        name: row.curve_name,
        curve_type: 'workflow',
        measurement: row.measurement ?? row.requirement?.value ?? null,
        point_count: row.point_count,
        standard_mnemonic: row.standard_mnemonic ?? null,
      })
    }
    byWell.set(well.well_id, well)
  })
  return [...byWell.values()].sort((left, right) => left.well_name.localeCompare(right.well_name))
}

function curveOption(curve: Curve, dataset: Dataset, well: Well): CurveOption {
  return {
    id: curve.curve_id,
    name: curve.name,
    meta: [curve.measurement ?? curve.standard_mnemonic ?? curve.curve_type, well.well_name, dataset.name].filter(Boolean).join(' / '),
    quantityType: curve.measurement ?? null,
  }
}

function uniqueCurveOptions(rows: CurveOption[]) {
  return Array.from(new Map(rows.map((row) => [row.id, row])).values()).sort((left, right) => left.name.localeCompare(right.name))
}

function panelMatchChart(config: Record<string, unknown>, curves: CurveOption[], xAxisTerm: string, yAxisTerm: string) {
  const colorBy = colorByConfig(config.colorBy)
  const colorAxisTerm = typeof config.colorAxisTerm === 'string' ? config.colorAxisTerm : ''
  return {
    xCurve: axisConfigForTerm(curves, xAxisTerm),
    yCurve: axisConfigForTerm(curves, yAxisTerm),
    colorBy,
    colorCurve: colorBy === 'curve' ? axisConfigForTerm(curves, colorAxisTerm) : null,
  } as CrossplotConfig
}

function axisConfigForTerm(curves: CurveOption[], term: string): CrossplotAxisConfig | null {
  const curve = bestCurveMatch(curves, term)
  return curve ? { curveId: curve.id, curveName: curve.name } : null
}

function datasetIdsForRows(rows: { datasetIds: string[]; id: string }[], rowIds: string[]) {
  const rowIdSet = new Set(rowIds)
  return uniqueStrings(rows.filter((row) => rowIdSet.has(row.id)).flatMap((row) => row.datasetIds))
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)))
}

function stringArrayConfig(value: unknown, fallback: string[]) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : fallback
}

function colorByConfig(value: unknown): CrossplotColorBy {
  return value === 'depth' || value === 'curve' || value === 'quality' || value === 'well' ? value : 'well'
}

function positiveConfig(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback
}

function swapBooleanConfig(
  config: Record<string, unknown>,
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void,
  left: CrossplotConfigKey,
  right: CrossplotConfigKey,
) {
  const leftValue = typeof config[left] === 'boolean' ? Boolean(config[left]) : null
  const rightValue = typeof config[right] === 'boolean' ? Boolean(config[right]) : null
  onChange(left, rightValue)
  onChange(right, leftValue)
}

function swapNumberConfig(
  config: Record<string, unknown>,
  onChange: (key: CrossplotConfigKey, value: boolean | number | string | string[] | null) => void,
  left: CrossplotConfigKey,
  right: CrossplotConfigKey,
) {
  const leftValue = typeof config[left] === 'number' || config[left] === null ? config[left] as number | null : null
  const rightValue = typeof config[right] === 'number' || config[right] === null ? config[right] as number | null : null
  onChange(left, rightValue)
  onChange(right, leftValue)
}

function bestCurveMatch(curves: CurveOption[], value: string) {
  const normalizedValue = normalize(value)
  if (!normalizedValue) return undefined
  return curves.find((curve) => [curve.name, curve.meta, curve.quantityType].map(normalize).includes(normalizedValue)) ??
    curves.find((curve) => [curve.name, curve.meta, curve.quantityType].map(normalize).some((item) => item.includes(normalizedValue)))
}

function filteredCurves(curves: CurveOption[], value: string) {
  const normalizedValue = normalize(value)
  return curves
    .filter((curve) => !normalizedValue || [curve.name, curve.meta, curve.quantityType].some((item) => normalize(item).includes(normalizedValue)))
    .slice(0, 80)
}

function formatAxisValue(value: number | null) {
  return value == null ? 'auto' : value.toFixed(2)
}

function normalize(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function isResolvedRow(value: unknown): value is ResolvedScopeRow {
  return typeof value === 'object' && value !== null && typeof (value as { well_id?: unknown }).well_id === 'string' && typeof (value as { curve_id?: unknown }).curve_id === 'string'
}
