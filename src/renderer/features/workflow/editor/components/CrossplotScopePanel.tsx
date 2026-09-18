import { useMemo } from 'react'
import { buildDatasetPanelRows } from '../../../crossplot/buildDatasetPanelRows'
import { PanelSection } from '../../../crossplot/components/panels/PanelSection'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { getWorkflowCrossplotAxisRows, getWorkflowCrossplotRows, getWorkflowCrossplotScope, hasWorkflowCrossplotLaunchInputs } from '../workflowCrossplot'
import { isResolvedRow } from './crossplotScopeHelpers'
import type { CrossplotConfigKey } from './crossplotScopeHelpers'
import {
  axisInputValue,
  crossplotPanelWells,
  curveOptionsForRows,
  curvePanelRows,
  datasetIdsForRows,
  panelMatchChart,
  stringArrayConfig,
  uniqueStrings,
  zonePanelRows,
} from './crossplotScopeHelpers'
import { WORKFLOW_PICKETT_NODE_TYPE } from '../nodes/pickett'
import { EntityPanel } from './EntityPanel'
import { IntervalSelector } from './IntervalSelector'
import { AxesConfigurationSection, LaunchButton, PickettLinesSection, ReferenceLinesSection } from './crossplotScopeParts'

interface Props {
  workflowId: string
  nodeId: string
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
