import { useDeferredValue, useMemo, useState } from 'react'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { VshaleBulkButtons } from './VshaleBulkButtons'
import { VshaleHistoryButtons } from './VshaleHistoryButtons'
import { useVshaleOverrideHistory } from './useVshaleOverrideHistory'
import { useVshaleStats } from './useVshaleStats'
import { applyOverrideToRows, clearOverridesForRows, mergeRowOverride, type EndpointSource, type VshaleRowOverride } from './vshaleConfig'
import { endpointNumericParams, getUserNodeEndpointConfig, rowOverrideFromUserNodeConfig, type UserNodeEndpointDescriptor } from './userNodeEndpointConfig'
import { UserNodeEndpointPreviewRows } from './UserNodeEndpointPreviewRows'
import { resolveUserNodeEndpointRows } from './resolveUserNodeEndpointRows'
import type { UserNodeMethod, UserNodeRecord } from '../../features/user-nodes/types'

interface Props { workflowId: string; nodeId: string; node: UserNodeRecord; descriptor: UserNodeEndpointDescriptor; methods: UserNodeMethod[]; selectedMethod: string | null; values: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }

export function UserNodeEndpointPreview({ workflowId, nodeId, node, descriptor, methods, selectedMethod, values, onChange }: Props) {
  const wells = useProjectStore((state) => state.wells)
  const workflow = useWorkflowStore((state) => state.getWorkflow(workflowId))
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const rows = useMemo(() => resolveUserNodeEndpointRows(workflow, nodeId, wells, node, descriptor), [descriptor, node, nodeId, wells, workflow])
  const filteredRows = useMemo(() => rows.filter((row) => `${row.wellName} ${row.zoneName}`.toLowerCase().includes(deferredQuery)), [deferredQuery, rows])
  const current = getUserNodeEndpointConfig(node, selectedMethod, values, descriptor)
  const { byRow, globalStats } = useVshaleStats(filteredRows)
  const patchValues = (patch: Record<string, unknown>) => {
    const next = { ...values, ...patch }
    const current = getUserNodeEndpointConfig(node, selectedMethod, next, descriptor)
    const numeric = endpointNumericParams(current, globalStats, next)
    onChange({ ...patch, ...numeric })
  }
  const history = useVshaleOverrideHistory(current.endpoint_overrides, (endpoint_overrides) => onChange({ endpoint_overrides }), `${workflowId}:${nodeId}:endpoint-overrides`)
  const patchRow = (key: string, patch: VshaleRowOverride) => history.apply(mergeRowOverride(current, key, patch))
  const propagate = (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => {
    const at = filteredRows.findIndex((row) => row.key === key)
    const targets = at < 0 ? [] : direction === 'up' ? filteredRows.slice(0, at) : filteredRows.slice(at + 1)
    if (targets.length) history.apply(applyOverrideToRows(current, targets.map((row) => row.key), patch))
  }
  const propagateZone = (key: string, patch: VshaleRowOverride) => {
    const source = rows.find((row) => row.key === key)
    const targets = source ? rows.filter((row) => row.zoneName === source.zoneName && row.wellId !== source.wellId) : []
    if (targets.length) history.apply(applyOverrideToRows(current, targets.map((row) => row.key), patch))
  }
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1 text-[11px] font-medium uppercase text-slate-300"><span>{current.min.label}</span><select className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" value={current.min.source} onChange={(event) => patchValues({ [current.min.sourceId]: event.target.value as EndpointSource, ...(event.target.value === 'manual' ? {} : { [current.min.manualId]: null }) })}>{current.min.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="space-y-1 text-[11px] font-medium uppercase text-slate-300"><span>{current.max.label}</span><select className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" value={current.max.source} onChange={(event) => patchValues({ [current.max.sourceId]: event.target.value as EndpointSource, ...(event.target.value === 'manual' ? {} : { [current.max.manualId]: null }) })}>{current.max.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    {(current.min.source === 'manual' || current.max.source === 'manual') && <div className="grid grid-cols-2 gap-2">
      <input type="number" value={current.min.manual ?? ''} disabled={current.min.source !== 'manual'} onChange={(event) => patchValues({ [current.min.manualId]: event.target.value ? Number(event.target.value) : null })} className="rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200 disabled:opacity-40" />
      <input type="number" value={current.max.manual ?? ''} disabled={current.max.source !== 'manual'} onChange={(event) => patchValues({ [current.max.manualId]: event.target.value ? Number(event.target.value) : null })} className="rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200 disabled:opacity-40" />
    </div>}
    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search wells or zones" className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] text-slate-500">{filteredRows.length} of {rows.length} rows shown</p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <VshaleBulkButtons canApply={filteredRows.length > 0} canClear={filteredRows.some((row) => Boolean(current.endpoint_overrides[row.key]))} onApply={() => history.apply(applyOverrideToRows(current, filteredRows.map((row) => row.key), rowOverrideFromUserNodeConfig(current)))} onClear={() => history.apply(clearOverridesForRows(current, filteredRows.map((row) => row.key)))} />
        <VshaleHistoryButtons canUndo={history.canUndo} canRedo={history.canRedo} onUndo={history.undo} onRedo={history.redo} />
      </div>
    </div>
    <UserNodeEndpointPreviewRows rows={filteredRows} config={current} stats={byRow} globalStats={globalStats} methods={methods} onRowChange={patchRow} onPropagate={propagate} onPropagateZone={propagateZone} />
  </div>
}
