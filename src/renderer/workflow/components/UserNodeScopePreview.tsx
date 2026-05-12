import { useDeferredValue, useMemo, useState } from 'react'
import { useWorkflowStore } from '../../stores/workflowStore'
import type { UserNodeMethod, UserNodeParam } from '../../features/user-nodes/types'
import type { Workflow } from '../types'
import type { ScopeV1Contract } from '../contracts/scopeV1'
import { filterScopeContract } from './targetScopeContract'
import { UserNodeScopeCell } from './UserNodeScopeCell'

interface Props { workflowId: string; nodeId: string; methods: UserNodeMethod[]; selectedMethod: string | null; params: UserNodeParam[]; values: Record<string, unknown>; onChange: (id: string, value: unknown, mode: 'debounced' | 'immediate') => void }
interface Row { key: string; well: string; zone: string; dataset: string; curve: string }
interface MethodColumn { key: string; label: string; kind: 'method'; value: string }
interface ParamColumn { key: string; label: string; kind: 'param'; param: UserNodeParam }
type Column = MethodColumn | ParamColumn

export function UserNodeScopePreview({ workflowId, nodeId, methods, selectedMethod, params, values, onChange }: Props) {
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const rows = useMemo(() => scopeRows(workflow, nodeId), [workflow, nodeId])
  const columns = useMemo(() => modelColumns(methods, selectedMethod, params), [methods, params, selectedMethod])
  const grid = { gridTemplateColumns: `repeat(${2 + columns.length}, minmax(0, 1fr))` }
  const filtered = useMemo(() => rows.filter((row) => rowText(row).includes(deferredQuery)), [deferredQuery, rows])
  return (
    <div className="space-y-3">
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search wells or zones" className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" />
      <p className="text-[11px] text-slate-500">{filtered.length} of {rows.length} rows shown</p>
      <div className="rounded-[6px] border border-elevated bg-base">
        <div className="grid gap-4 border-b border-elevated px-3 py-2 text-[10px] uppercase tracking-normal text-slate-500 items-center" style={grid}>
          <span className="min-w-0 text-left">Well</span><span className="min-w-0 text-left">Zone</span>{columns.map((column) => <span key={column.key} className="min-w-0 text-left">{column.label}</span>)}
        </div>
        {filtered.map((row) => (
          <div key={row.key} className="grid gap-4 px-3 py-2 text-[11px] font-semibold text-slate-200 items-center" style={grid}>
            <span className="min-w-0 truncate text-left">{row.well}</span><span className="min-w-0 truncate text-left">{row.zone}</span>{columns.map((column) => <Cell key={column.key} column={column} values={values} onChange={onChange} />)}
          </div>
        ))}
      </div>
    </div>
  )
}

function scopeRows(workflow: Workflow | undefined, nodeId: string): Row[] {
  const edge = workflow?.edges.find((item) => item.targetNodeId === nodeId)
  const scope = workflow?.nodes.find((node) => node.id === edge?.sourceNodeId && node.type === 'scope')
  const target = workflow?.nodes.find((node) => node.id === nodeId)
  const contract = filterScopeContract(scope?.outputs?.scope as ScopeV1Contract | undefined, String(target?.type ?? ''), target?.config ?? {})
  const rows = contract?.resolved?.flatMap((item, index) => {
    const zones = item.zones?.length ? item.zones : [{ zone_id: 'full', zone_name: 'Full interval' }]
    return zones.map((zone) => ({
      key: `${item.well_id}:${zone.zone_id}:${index}`,
      well: item.well_name,
      zone: zone.zone_name,
      dataset: item.dataset_name,
      curve: item.curve_name,
    }))
  }) ?? []
  return rows.length > 0 ? rows : [{ key: 'default', well: 'Default', zone: 'All rows', dataset: '', curve: '' }]
}

function rowText(row: Row) {
  return `${row.well} ${row.zone} ${row.dataset} ${row.curve}`.toLowerCase()
}

function modelColumns(methods: UserNodeMethod[], selected: string | null, params: UserNodeParam[]): Column[] {
  const method = methods.find((item) => item.id === selected) ?? methods[0]
  return [
    ...(method ? [{ key: 'method', label: 'Method', kind: 'method', value: method.label } satisfies MethodColumn] : []),
    ...params.map((param) => ({ key: param.id, label: param.label || param.id, kind: 'param', param } satisfies ParamColumn)),
  ]
}

function Cell({ column, values, onChange }: { column: Column; values: Record<string, unknown>; onChange: Props['onChange'] }) {
  if (column.kind === 'method') return <span className="min-w-0 truncate text-left">{column.value}</span>
  return <UserNodeScopeCell param={column.param} value={values[column.param.id] ?? column.param.default ?? null} onChange={(value, mode) => onChange(column.param.id, value, mode)} />
}
