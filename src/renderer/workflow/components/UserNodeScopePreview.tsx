import { useDeferredValue, useMemo, useState } from 'react'
import { useWorkflowStore } from '../../stores/workflowStore'
import type { UserNodeMethod, UserNodeParam } from '../../features/user-nodes/types'
import type { Workflow } from '../types'
import type { ScopeV1Contract } from '../contracts/scopeV1'
import { filterScopeContract } from './targetScopeContract'

interface Props { workflowId: string; nodeId: string; methods: UserNodeMethod[]; selectedMethod: string | null; params: UserNodeParam[]; values: Record<string, unknown> }
interface Row { key: string; well: string; zone: string; dataset: string; curve: string }
interface Column { key: string; label: string; value: string }

export function UserNodeScopePreview({ workflowId, nodeId, methods, selectedMethod, params, values }: Props) {
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const rows = useMemo(() => scopeRows(workflow, nodeId), [workflow, nodeId])
  const columns = useMemo(() => modelColumns(methods, selectedMethod, params, values), [methods, params, selectedMethod, values])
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
            <span className="min-w-0 truncate text-left">{row.well}</span><span className="min-w-0 truncate text-left">{row.zone}</span>{columns.map((column) => <span key={column.key} className="min-w-0 truncate text-left">{column.value}</span>)}
          </div>
        ))}
        {rows.length === 0 && <p className="px-3 py-4 text-[11px] text-slate-500">Connect a Scope node to preview user-node rows.</p>}
      </div>
    </div>
  )
}

function scopeRows(workflow: Workflow | undefined, nodeId: string): Row[] {
  const edge = workflow?.edges.find((item) => item.targetNodeId === nodeId)
  const scope = workflow?.nodes.find((node) => node.id === edge?.sourceNodeId && node.type === 'scope')
  const target = workflow?.nodes.find((node) => node.id === nodeId)
  const contract = filterScopeContract(scope?.outputs?.scope as ScopeV1Contract | undefined, String(target?.type ?? ''), target?.config ?? {})
  return contract?.resolved?.flatMap((item, index) => {
    const zones = item.zones?.length ? item.zones : [{ zone_id: 'full', zone_name: 'Full interval' }]
    return zones.map((zone) => ({
      key: `${item.well_id}:${zone.zone_id}:${index}`,
      well: item.well_name,
      zone: zone.zone_name,
      dataset: item.dataset_name,
      curve: item.curve_name,
    }))
  }) ?? []
}

function rowText(row: Row) {
  return `${row.well} ${row.zone} ${row.dataset} ${row.curve}`.toLowerCase()
}

function modelColumns(methods: UserNodeMethod[], selected: string | null, params: UserNodeParam[], values: Record<string, unknown>): Column[] {
  const method = methods.find((item) => item.id === selected) ?? methods[0]
  return [
    ...(method ? [{ key: 'method', label: 'Method', value: method.label }] : []),
    ...params.map((param) => ({ key: param.id, label: param.label || param.id, value: valueText(values[param.id] ?? param.default) })),
  ]
}

function valueText(value: unknown) {
  if (value == null || value === '') return '-'
  if (typeof value === 'boolean') return value ? 'On' : 'Off'
  return String(value)
}
