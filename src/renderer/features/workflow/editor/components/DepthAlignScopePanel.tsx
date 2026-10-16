/**
 * Depth Alignment node properties: scope-oracle style selection of wells,
 * datasets, and the reference/target curves, then a launch that opens the
 * Depth Alignment plot for that pair.
 */
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { PanelSection } from '../../../crossplot/components/panels/PanelSection'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { candidateRowsForNode, connectedRowsForPort, connectedScope, isResolvedRow, stringArrayConfig } from '../workflowCrossplotScope'
import { buildDepthAlignPanelRows, isWorkflowDepthAlignViewType } from '../workflowDepthAlign'
import { bestCurveMatch, crossplotPanelWells, curvePanelRows, filteredCurves, uniqueStrings } from './crossplotScopeHelpers'
import type { CurveOption } from './crossplotScopeHelpers'
import { EntityPanel } from './EntityPanel'
import { LaunchButton } from './crossplotScopeParts'

interface Props {
  workflowId: string
  nodeId: string
}

export function DepthAlignScopePanel({ workflowId, nodeId }: Props) {
  const workflow = useWorkflowStore((state) => state.getWorkflow(workflowId))
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig)
  const wells = useProjectStore((state) => state.wells)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  const scope = useMemo(() => (workflow ? connectedScope(workflow, nodeId) : null), [nodeId, workflow])
  const connectedRows = useMemo(() => {
    if (!workflow) return []
    return [...connectedRowsForPort(workflow, nodeId, 'reference'), ...connectedRowsForPort(workflow, nodeId, 'target')].filter(isResolvedRow)
  }, [nodeId, workflow])
  const rows = useMemo(() => {
    if (!workflow || !node || !isWorkflowDepthAlignViewType(node.type)) return []
    return candidateRowsForNode(scope, workflow, node, connectedRows)
  }, [connectedRows, node, scope, workflow])
  const panelWells = useMemo(() => (rows.length > 0 ? crossplotPanelWells(wells, rows) : wells), [rows, wells])
  const allWellIds = useMemo(() => uniqueStrings(panelWells.map((well) => well.well_id)), [panelWells])
  const allDatasetIds = useMemo(() => uniqueStrings(panelWells.flatMap((well) => well.datasets.map((dataset) => dataset.id))), [panelWells])
  const selectedWellIds = stringArrayConfig(node?.config.selectedWellIds, allWellIds)
  const selectedDatasetIds = stringArrayConfig(node?.config.selectedDatasetIds, allDatasetIds)
  const allCurveRows = useMemo(() => curvePanelRows(rows, panelWells, allWellIds, allDatasetIds), [allDatasetIds, allWellIds, rows, panelWells])
  const curveRows = useMemo(() => curvePanelRows(rows, panelWells, selectedWellIds, selectedDatasetIds), [rows, panelWells, selectedDatasetIds, selectedWellIds])
  const curveOptions = curveRows.length > 0 ? curveRows : allCurveRows
  const referenceName = typeof node?.config.referenceCurveName === 'string' ? node.config.referenceCurveName : ''
  const targetName = typeof node?.config.targetCurveName === 'string' ? node.config.targetCurveName : ''
  const panelRows = useMemo(
    () => buildDepthAlignPanelRows(panelWells, [referenceName, targetName], new Set(selectedWellIds), new Set(selectedDatasetIds)),
    [panelWells, referenceName, selectedDatasetIds, selectedWellIds, targetName],
  )
  const selectedDatasetRowIds = useMemo(
    () => panelRows.datasetRows.filter((row) => row.datasetIds.some((datasetId) => selectedDatasetIds.includes(datasetId))).map((row) => row.id),
    [panelRows.datasetRows, selectedDatasetIds],
  )
  const connectedReference = useMemo(() => (workflow ? connectedRowsForPort(workflow, nodeId, 'reference').filter(isResolvedRow)[0] : undefined), [nodeId, workflow])
  const connectedTarget = useMemo(() => (workflow ? connectedRowsForPort(workflow, nodeId, 'target').filter(isResolvedRow)[0] : undefined), [nodeId, workflow])

  const updateConfig = (key: string, value: boolean | number | string | string[] | null) => {
    const latestNode = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)
    if (!latestNode) return
    updateNodeConfig(workflowId, nodeId, { ...latestNode.config, [key]: value })
  }
  const toggleSelection = (key: 'selectedDatasetIds' | 'selectedWellIds', selected: string[], id: string) => {
    updateConfig(key, selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  }
  const toggleDatasetRow = (id: string) => {
    const row = panelRows.datasetRows.find((item) => item.id === id)
    if (!row) return
    const rowSelected = row.datasetIds.some((datasetId) => selectedDatasetIds.includes(datasetId))
    updateConfig(
      'selectedDatasetIds',
      rowSelected
        ? selectedDatasetIds.filter((datasetId) => !row.datasetIds.includes(datasetId))
        : uniqueStrings([...selectedDatasetIds, ...row.datasetIds]),
    )
  }
  const pickCurve = (side: 'reference' | 'target', curve: CurveOption) => {
    updateConfig(side === 'reference' ? 'referenceCurveName' : 'targetCurveName', curve.name)
    updateConfig(side === 'reference' ? 'referenceCurveId' : 'targetCurveId', curve.id)
  }
  const typeCurve = (side: 'reference' | 'target', value: string) => {
    updateConfig(side === 'reference' ? 'referenceCurveName' : 'targetCurveName', value)
    updateConfig(side === 'reference' ? 'referenceCurveId' : 'targetCurveId', '')
  }
  const launchDepthAlign = () => {
    void runWorkflow(workflowId, nodeId).catch(() => undefined)
  }

  if (!node || !isWorkflowDepthAlignViewType(node.type)) {
    return (
      <div className="flex flex-col gap-4 p-1">
        <p className="sticky top-0 z-10 bg-slate-900/95 px-1 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">Depth Alignment Scope</p>
        <div className="rounded-[6px] border border-dashed border-slate-700 p-3 text-center">
          <p className="text-[10px] italic text-slate-500">Select a Depth Alignment node to configure its curves.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 overflow-x-hidden overflow-y-auto p-1">
      <div className="flex flex-col gap-2">
        <p className="sticky top-0 z-10 bg-slate-900/95 px-1 py-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">Depth Alignment Scope</p>
        <div className="rounded-[6px] border border-slate-800 bg-slate-900/40 p-2">
          <p className="text-[10px] text-slate-400">{scope?.summary || `${panelWells.length} wells · ${curveOptions.length} curves`}</p>
          {scope?.requirement && <p className="mt-1 text-[9px] uppercase tracking-wide text-blue-400">{scope.requirement.value}</p>}
        </div>
        <LaunchButton disabled={false} label="Depth Alignment" onLaunch={launchDepthAlign} />
        {node.error && <p className="text-[11px] text-red-400">{node.error}</p>}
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
              rows={panelRows.datasetRows.map((row) => ({ id: row.id, name: row.name, satisfies: row.satisfies, meta: row.meta }))}
              selected={selectedDatasetRowIds}
              matchingIds={panelRows.matchingDatasetIds}
              onToggle={toggleDatasetRow}
              onSelectAll={(ids) => updateConfig('selectedDatasetIds', uniqueStrings(panelRows.datasetRows.filter((row) => ids.includes(row.id)).flatMap((row) => row.datasetIds)))}
              onClearAll={() => updateConfig('selectedDatasetIds', [])}
            />
          </div>
        </PanelSection>
        <PanelSection title="Curves">
          <div className="flex flex-col gap-3">
            <CurvePicker
              ariaLabel="Reference curve search"
              connectedName={connectedReference?.curve_name}
              curves={curveOptions}
              label="Reference curve"
              value={referenceName}
              onChange={(value) => typeCurve('reference', value)}
              onSelect={(curve) => pickCurve('reference', curve)}
            />
            <CurvePicker
              ariaLabel="Target curve search"
              connectedName={connectedTarget?.curve_name}
              curves={curveOptions}
              label="Target curve (to align)"
              value={targetName}
              onChange={(value) => typeCurve('target', value)}
              onSelect={(curve) => pickCurve('target', curve)}
            />
            {curveOptions.length === 0 && (
              <p className="text-[10px] italic text-slate-500">No curves in the selected wells and datasets.</p>
            )}
          </div>
        </PanelSection>
      </div>
    </div>
  )
}

function CurvePicker({
  ariaLabel,
  connectedName,
  curves,
  label,
  onChange,
  onSelect,
  value,
}: {
  ariaLabel: string
  connectedName?: string
  curves: CurveOption[]
  label: string
  onChange: (value: string) => void
  onSelect: (curve: CurveOption) => void
  value: string
}) {
  const [open, setOpen] = useState(false)
  const suggestions = useMemo(() => filteredCurves(curves, value), [curves, value])
  const selected = bestCurveMatch(curves, value)

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-300">{label}</span>
        {connectedName && <span className="text-[10px] text-slate-500">input: {connectedName}</span>}
      </div>
      <div className="relative">
        <div className="flex items-center gap-2 rounded-[6px] border border-slate-700 bg-black px-2 py-2 focus-within:border-blue-500">
          <Search size={14} className="shrink-0 text-slate-500" />
          <input
            aria-label={ariaLabel}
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
                  onSelect(curve)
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
      {selected && selected.name !== value && <p className="text-[10px] text-slate-500">matches {selected.name}</p>}
    </div>
  )
}
