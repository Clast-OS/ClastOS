import { useWorkflowStore } from '../../stores/workflowStore'
import type { ScopeQuery } from './scopeQueryTypes'

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

const splitList = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean)
const joinList = (value: string[] | undefined) => (value ?? []).join(', ')

export function ScopeQueryEditor({ workflowId, nodeId, config }: Props) {
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig)
  const query = (config.query as ScopeQuery | undefined) ?? {}
  const patch = (next: ScopeQuery) => updateNodeConfig(workflowId, nodeId, { ...config, query: { ...query, ...next, wells: { ...(query.wells ?? {}), ...(next.wells ?? {}) }, datasets: { ...(query.datasets ?? {}), ...(next.datasets ?? {}) }, curves: { ...(query.curves ?? {}), ...(next.curves ?? {}) }, zones: { ...(query.zones ?? {}), ...(next.zones ?? {}) } } })
  const inputCls = 'w-full rounded-[6px] border border-[#1E2530] bg-[#0D1117] px-3 py-2 text-sm text-slate-200'

  return <div className="space-y-3 rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-3">
    <p className="text-xs uppercase tracking-widest text-slate-500">Scope Query</p>
    <input className={inputCls} placeholder="Well names: W1, W2" value={joinList(query.wells?.name_in)} onChange={(e) => patch({ wells: { name_in: splitList(e.target.value) } })} />
    <input className={inputCls} placeholder="Dataset names: FINAL, INTERPRETED" value={joinList(query.datasets?.name_in)} onChange={(e) => patch({ datasets: { name_in: splitList(e.target.value) } })} />
    <div className="grid grid-cols-2 gap-2">
      <input className={inputCls} placeholder="Curve mnemonics: GR, SGR" value={joinList(query.curves?.mnemonics)} onChange={(e) => patch({ curves: { mnemonics: splitList(e.target.value) } })} />
      <input className={inputCls} placeholder="Measurements: gamma_ray" value={joinList(query.curves?.measurement_in ?? query.curves?.quantity_type_in)} onChange={(e) => patch({ curves: { measurement_in: splitList(e.target.value) } })} />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <select className={inputCls} value={query.zone_mode ?? 'full_dataset'} onChange={(e) => patch({ zone_mode: e.target.value as ScopeQuery['zone_mode'] })}>
        <option value="full_dataset">Full dataset</option>
        <option value="zones">Zones</option>
      </select>
      <input className={inputCls} placeholder="Zone dataset name" value={query.zone_dataset_name ?? ''} onChange={(e) => patch({ zone_dataset_name: e.target.value })} />
    </div>
    <input className={inputCls} placeholder="Zone names: A, B" value={joinList(query.zone_names ?? query.zones?.names)} onChange={(e) => patch({ zone_names: splitList(e.target.value), zones: { names: splitList(e.target.value) } })} />
  </div>
}
