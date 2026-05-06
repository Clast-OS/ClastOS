import { useDeferredValue, useMemo, useState } from 'react'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { VshaleBulkButtons } from './VshaleBulkButtons'
import { VshaleHistoryButtons } from './VshaleHistoryButtons'
import { resolveVshaleRows } from './resolveVshaleRows'
import { useVshaleOverrideHistory } from './useVshaleOverrideHistory'
import { useVshaleStats } from './useVshaleStats'
import { applyOverrideToRows, clearOverridesForRows, mergeRowOverride, type VshaleRowOverride } from './vshaleConfig'
import { asVshaleConfig, getUserNodeEndpointConfig, rowOverrideFromUserNodeConfig } from './userNodeEndpointConfig'
import { UserNodeEndpointPreviewRows } from './UserNodeEndpointPreviewRows'
import type { UserNodeMethod, UserNodeRecord } from '../../features/user-nodes/types'

interface Props { workflowId: string; nodeId: string; node: UserNodeRecord; methods: UserNodeMethod[]; selectedMethod: string | null; values: Record<string, unknown>; onChange: (id: string, value: unknown) => void }

export function UserNodeEndpointPreview({ workflowId, nodeId, node, methods, selectedMethod, values, onChange }: Props) {
  const wells = useProjectStore((state) => state.wells)
  const workflow = useWorkflowStore((state) => state.getWorkflow(workflowId))
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const rows = useMemo(() => resolveVshaleRows(workflow, nodeId, wells), [nodeId, wells, workflow])
  const filteredRows = useMemo(() => rows.filter((row) => `${row.wellName} ${row.zoneName}`.toLowerCase().includes(deferredQuery)), [deferredQuery, rows])
  const current = getUserNodeEndpointConfig(node, selectedMethod, values)
  const { byRow, globalStats } = useVshaleStats(filteredRows)
  const history = useVshaleOverrideHistory(current.endpoint_overrides, (endpoint_overrides) => onChange('endpoint_overrides', endpoint_overrides), `${workflowId}:${nodeId}:endpoint-overrides`)
  const patchRow = (key: string, patch: VshaleRowOverride) => history.apply(mergeRowOverride(asVshaleConfig(current), key, patch))
  const propagate = (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => {
    const at = filteredRows.findIndex((row) => row.key === key)
    const targets = at < 0 ? [] : direction === 'up' ? filteredRows.slice(0, at) : filteredRows.slice(at + 1)
    if (targets.length) history.apply(applyOverrideToRows(asVshaleConfig(current), targets.map((row) => row.key), patch))
  }
  const propagateZone = (key: string, patch: VshaleRowOverride) => {
    const source = rows.find((row) => row.key === key)
    const targets = source ? rows.filter((row) => row.zoneName === source.zoneName && row.wellId !== source.wellId) : []
    if (targets.length) history.apply(applyOverrideToRows(asVshaleConfig(current), targets.map((row) => row.key), patch))
  }
  return <div className="space-y-3">
    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search wells or zones" className="w-full rounded-[6px] border border-elevated bg-base px-3 py-2 text-sm text-slate-200" />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] text-slate-500">{filteredRows.length} of {rows.length} rows shown</p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <VshaleBulkButtons canApply={filteredRows.length > 0} canClear={filteredRows.some((row) => Boolean(current.endpoint_overrides[row.key]))} onApply={() => history.apply(applyOverrideToRows(asVshaleConfig(current), filteredRows.map((row) => row.key), rowOverrideFromUserNodeConfig(current)))} onClear={() => history.apply(clearOverridesForRows(asVshaleConfig(current), filteredRows.map((row) => row.key)))} />
        <VshaleHistoryButtons canUndo={history.canUndo} canRedo={history.canRedo} onUndo={history.undo} onRedo={history.redo} />
      </div>
    </div>
    <UserNodeEndpointPreviewRows rows={filteredRows} config={current} stats={byRow} globalStats={globalStats} methods={methods} onRowChange={patchRow} onPropagate={propagate} onPropagateZone={propagateZone} />
  </div>
}
