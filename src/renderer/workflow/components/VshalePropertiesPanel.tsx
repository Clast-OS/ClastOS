import { useDeferredValue, useMemo, useState } from 'react'
import { Play } from 'lucide-react'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { runWorkflow } from '../runWorkflow'
import { VshaleBulkButtons } from './VshaleBulkButtons'
import { VshalePreviewRows } from './VshalePreviewRows'
import { VshaleHistoryButtons } from './VshaleHistoryButtons'
import { applyOverrideToRows, clearOverridesForRows, getVshaleConfig, GR_MAX_OPTIONS, GR_MIN_OPTIONS, mergeRowOverride, METHOD_OPTIONS, numericFieldPatch, rowOverrideFromConfig, type VshaleRowOverride } from './vshaleConfig'
import { resolveVshaleRows } from './resolveVshaleRows'
import { useVshaleHistoryHotkeys } from './useVshaleHistoryHotkeys'
import { useVshaleStats } from './useVshaleStats'
import { useVshaleOverrideHistory } from './useVshaleOverrideHistory'

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

export function VshalePropertiesPanel({ workflowId, nodeId, config }: Props) {
  const wells = useProjectStore((s) => s.wells)
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')
  const [running, setRunning] = useState(false)
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const current = getVshaleConfig(config)
  const rows = useMemo(() => resolveVshaleRows(workflow, nodeId, wells), [nodeId, wells, workflow])
  const filteredRows = useMemo(() => rows.filter((row) => `${row.wellName} ${row.zoneName}`.toLowerCase().includes(deferredQuery)), [deferredQuery, rows])
  const visibleRows = useMemo(() => expanded ? filteredRows : filteredRows.slice(0, 5), [expanded, filteredRows])
  const { byRow, globalStats } = useVshaleStats(visibleRows)
  const patch = (next: Record<string, unknown>) => updateNodeConfig(workflowId, nodeId, { ...config, ...next })
  const history = useVshaleOverrideHistory(current.endpoint_overrides, (endpoint_overrides) => patch({ endpoint_overrides }), `${workflowId}:${nodeId}`)
  useVshaleHistoryHotkeys(history.undo, history.redo, history.canUndo, history.canRedo)
  const patchRow = (key: string, next: VshaleRowOverride) => history.apply(mergeRowOverride(current, key, next))
  const propagateRows = (key: string, next: VshaleRowOverride, direction: 'up' | 'down') => {
    const at = filteredRows.findIndex((row) => row.key === key)
    const targets = at < 0 ? [] : (direction === 'up' ? filteredRows.slice(0, at) : filteredRows.slice(at + 1))
    if (!targets.length) return
    history.apply(applyOverrideToRows(current, targets.map((row) => row.key), next))
  }
  const propagateZoneRows = (key: string, next: VshaleRowOverride) => {
    const source = rows.find((row) => row.key === key)
    if (!source) return
    const targets = rows.filter((row) => row.zoneName === source.zoneName && row.wellId !== source.wellId)
    if (!targets.length) return
    history.apply(applyOverrideToRows(current, targets.map((row) => row.key), next))
  }
  const filteredKeys = filteredRows.map((row) => row.key)
  return <div className="space-y-3 rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-3">
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs uppercase tracking-widest text-slate-500">Vshale</p>
      <button
        type="button"
        disabled={running}
        onClick={() => {
          setRunning(true)
          void runWorkflow(workflowId).finally(() => setRunning(false))
        }}
        className="flex items-center gap-1 rounded-[6px] bg-[#3B82F6] px-3 py-1 text-xs text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Play size={12} />
        {running ? 'Running' : 'Run module'}
      </button>
    </div>
    {node?.error && <p className="text-[11px] text-red-400">{node.error}</p>}
    <label className="space-y-1 text-[11px] text-slate-300"><span>GR Method</span><select className="w-full rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-2 py-1 text-slate-200" value={current.method} onChange={(e) => patch({ method: e.target.value })}>{METHOD_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1 text-[11px] text-slate-300"><span>GR MIN (CLEAN)</span><select className="w-full rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-2 py-1 text-slate-200" value={current.gr_min_source} onChange={(e) => patch({ gr_min_source: e.target.value, ...numericFieldPatch(e.target.value as never, current.gr_min_manual, 'min') })}>{GR_MIN_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="space-y-1 text-[11px] text-slate-300"><span>GR MAX (SHALE)</span><select className="w-full rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-2 py-1 text-slate-200" value={current.gr_max_source} onChange={(e) => patch({ gr_max_source: e.target.value, ...numericFieldPatch(e.target.value as never, current.gr_max_manual, 'max') })}>{GR_MAX_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    {(current.gr_min_source === 'manual' || current.gr_max_source === 'manual') && <div className="grid grid-cols-2 gap-2">
      <input type="number" value={current.gr_min_manual ?? ''} disabled={current.gr_min_source !== 'manual'} onChange={(e) => patch({ gr_min_manual: e.target.value ? Number(e.target.value) : null, ...numericFieldPatch('manual', e.target.value ? Number(e.target.value) : null, 'min') })} className="rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-2 py-1 text-sm text-slate-200 disabled:opacity-40" />
      <input type="number" value={current.gr_max_manual ?? ''} disabled={current.gr_max_source !== 'manual'} onChange={(e) => patch({ gr_max_manual: e.target.value ? Number(e.target.value) : null, ...numericFieldPatch('manual', e.target.value ? Number(e.target.value) : null, 'max') })} className="rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-2 py-1 text-sm text-slate-200 disabled:opacity-40" />
    </div>}
    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search wells or zones" className="w-full rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-3 py-2 text-sm text-slate-200" />
    <div className="flex items-center justify-between gap-3">
      <p className="text-[11px] text-slate-500">Left click `GR Min` or `GR Max` to edit the numeric value. Right click a value or method to choose a computed source inline. Blue rows are overridden.</p>
      <div className="flex items-center gap-2">
        <VshaleBulkButtons canApply={filteredKeys.length > 0} canClear={filteredKeys.some((key) => Boolean(current.endpoint_overrides?.[key]))} onApply={() => history.apply(applyOverrideToRows(current, filteredKeys, rowOverrideFromConfig(current)))} onClear={() => history.apply(clearOverridesForRows(current, filteredKeys))} />
        <VshaleHistoryButtons canUndo={history.canUndo} canRedo={history.canRedo} onUndo={history.undo} onRedo={history.redo} />
        {filteredRows.length > 5 && <button type="button" onClick={() => setExpanded((value) => !value)} className="rounded-[6px] border border-[#1E2530] px-3 py-1 text-xs text-slate-300">{expanded ? 'Show less' : `Show all (${filteredRows.length})`}</button>}
      </div>
    </div>
    <p className="text-[11px] text-slate-500">{visibleRows.length} of {filteredRows.length} rows shown</p>
    <div className={expanded ? 'max-h-[360px] overflow-y-auto' : ''}>
      <VshalePreviewRows rows={visibleRows} config={current} stats={byRow} globalStats={globalStats} onRowChange={patchRow} onPropagate={propagateRows} onPropagateZone={propagateZoneRows} />
    </div>
  </div>
}
