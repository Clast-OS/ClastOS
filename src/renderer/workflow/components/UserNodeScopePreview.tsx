import { useDeferredValue, useMemo, useState } from 'react'
import { useWorkflowStore } from '../../stores/workflowStore'
import type { UserNodeMethod, UserNodeParam, UserNodeRecord } from '../../features/user-nodes/types'
import { VshaleBulkButtons } from './VshaleBulkButtons'
import { VshaleHistoryButtons } from './VshaleHistoryButtons'
import { UserNodeParamGroups } from './UserNodeParamGroups'
import { UserNodeScopePreviewRows } from './UserNodeScopePreviewRows'
import { applyOverrideToRows, clearOverridesForRows, mergeRowOverride, type VshaleRowOverride } from './vshaleConfig'
import { resolveUserNodeScopeRows } from './resolveUserNodeScopeRows'
import { useUserNodeScopeStats } from './useUserNodeScopeStats'
import { useVshaleHistoryHotkeys } from './useVshaleHistoryHotkeys'
import { useVshaleOverrideHistory } from './useVshaleOverrideHistory'
import { getUserNodeScopeConfig, rowOverrideFromUserNodeScope, scopeValue, type UserNodePreviewSource } from './userNodeScopeConfig'

interface Props { workflowId: string; nodeId: string; node: UserNodeRecord; methods: UserNodeMethod[]; selectedMethod: string | null; params: UserNodeParam[]; values: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void }

export function UserNodeScopePreview({ workflowId, nodeId, node, methods, selectedMethod, params, values, onChange }: Props) {
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const rows = useMemo(() => resolveUserNodeScopeRows(workflow, nodeId, node), [node, nodeId, workflow])
  const filteredRows = useMemo(() => rows.filter((row) => `${row.wellName} ${row.zoneName}`.toLowerCase().includes(deferredQuery)), [deferredQuery, rows])
  const config = useMemo(() => getUserNodeScopeConfig(params, selectedMethod, values), [params, selectedMethod, values])
  const { byRow, globalByParam } = useUserNodeScopeStats(filteredRows, params)
  const controls = params.filter((param) => param.type !== 'number')
  const history = useVshaleOverrideHistory(config.endpoint_overrides, (endpoint_overrides) => onChange({ endpoint_overrides }), `${workflowId}:${nodeId}:scope-overrides`)
  useVshaleHistoryHotkeys(history.undo, history.redo, history.canUndo, history.canRedo)
  const patchParam = (param: UserNodeParam, source: UserNodePreviewSource, manual: number | null) => onChange({
    [`${param.id}_source`]: source,
    [`${param.id}_manual`]: source === 'manual' ? manual : null,
    [param.id]: scopeValue(source, globalByParam[param.id] ?? null, globalByParam[param.id] ?? null, manual, typeof param.default === 'number' ? param.default : null) ?? param.default ?? null,
  })
  const patchRow = (key: string, patch: VshaleRowOverride) => history.apply(mergeRowOverride(config, key, patch))
  const propagate = (key: string, patch: VshaleRowOverride, direction: 'up' | 'down') => {
    const at = filteredRows.findIndex((row) => row.key === key)
    const targets = at < 0 ? [] : direction === 'up' ? filteredRows.slice(0, at) : filteredRows.slice(at + 1)
    if (targets.length) history.apply(applyOverrideToRows(config, targets.map((row) => row.key), patch))
  }
  const propagateZone = (key: string, patch: VshaleRowOverride) => {
    const source = rows.find((row) => row.key === key)
    const targets = source ? rows.filter((row) => row.zoneId === source.zoneId && row.wellId !== source.wellId) : []
    if (targets.length) history.apply(applyOverrideToRows(config, targets.map((row) => row.key), patch))
  }
  return <div className="space-y-3">
    {config.fields.length > 0 && <div className="grid grid-cols-2 gap-2">
      {config.fields.map((field) => <label key={field.param.id} className="space-y-1 text-[11px] font-medium uppercase text-slate-300">
        <span>{field.param.label}</span>
        <select className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" value={field.source} onChange={(event) => patchParam(field.param, event.target.value as UserNodePreviewSource, field.manual)}>
          {field.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {field.source === 'manual' && <input type="number" value={field.manual ?? ''} onChange={(event) => patchParam(field.param, 'manual', event.target.value ? Number(event.target.value) : null)} className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" />}
      </label>)}
    </div>}
    {controls.length > 0 && <UserNodeParamGroups groups={new Map([['Parameters', controls]])} params={values} onChange={(id, value) => onChange({ [id]: value })} />}
    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search wells or zones" className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] text-slate-500">{filteredRows.length} of {rows.length} rows shown</p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <VshaleBulkButtons canApply={filteredRows.length > 0} canClear={filteredRows.some((row) => Boolean(config.endpoint_overrides[row.key]))} onApply={() => history.apply(applyOverrideToRows(config, filteredRows.map((row) => row.key), rowOverrideFromUserNodeScope(config)))} onClear={() => history.apply(clearOverridesForRows(config, filteredRows.map((row) => row.key)))} />
        <VshaleHistoryButtons canUndo={history.canUndo} canRedo={history.canRedo} onUndo={history.undo} onRedo={history.redo} />
      </div>
    </div>
    <UserNodeScopePreviewRows rows={filteredRows} config={config} methods={methods} byRow={byRow} globalByParam={globalByParam} onRowChange={patchRow} onPropagate={propagate} onPropagateZone={propagateZone} />
  </div>
}
