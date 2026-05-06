import { useDeferredValue, useMemo, useState } from 'react'
import { useWorkflowStore } from '../../stores/workflowStore'
import type { Workflow } from '../types'
import type { ScopeV1Contract } from '../contracts/scopeV1'

interface Props { workflowId: string; nodeId: string }
interface Row { key: string; well: string; zone: string; dataset: string; curve: string }

export function UserNodeScopePreview({ workflowId, nodeId }: Props) {
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const rows = useMemo(() => scopeRows(workflow, nodeId), [workflow, nodeId])
  const filtered = useMemo(() => rows.filter((row) => rowText(row).includes(deferredQuery)), [deferredQuery, rows])
  return (
    <div className="space-y-3">
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search wells or zones" className="w-full rounded-[6px] border border-elevated bg-base px-3 py-2 text-sm text-slate-200" />
      <p className="text-[11px] text-slate-500">{filtered.length} of {rows.length} rows shown</p>
      <div className="rounded-[6px] border border-elevated bg-base">
        <div className="grid grid-cols-[1fr,1fr,1fr,1fr] gap-2 border-b border-elevated px-3 py-2 text-[10px] uppercase tracking-widest text-slate-500">
          <span>Well</span><span>Zone</span><span>Dataset</span><span>Curve</span>
        </div>
        {filtered.map((row) => (
          <div key={row.key} className="grid grid-cols-[1fr,1fr,1fr,1fr] gap-2 px-3 py-2 text-[11px] text-slate-200">
            <span className="truncate font-semibold">{row.well}</span><span className="truncate">{row.zone}</span><span className="truncate">{row.dataset}</span><span className="truncate">{row.curve}</span>
          </div>
        ))}
        {rows.length === 0 && <p className="px-3 py-4 text-[11px] text-slate-500">Connect a Scope node to preview user-node rows.</p>}
      </div>
    </div>
  )
}

function scopeRows(workflow: Workflow | undefined, nodeId: string): Row[] {
  const sourceId = workflow?.edges.find((edge) => edge.targetNodeId === nodeId)?.sourceNodeId
  const scope = workflow?.nodes.find((node) => node.id === sourceId && node.type === 'scope')
  const contract = scope?.outputs?.scope as ScopeV1Contract | undefined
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
