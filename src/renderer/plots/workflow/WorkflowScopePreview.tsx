import type { Well } from '../../features/project-browser/types'

interface Props {
  activeWellId: string | null
  computeConfig: Record<string, unknown> | null
  config: Record<string, unknown>
  output: unknown
  wells: Well[]
}

export function WorkflowScopePreview({ activeWellId, computeConfig, config, output, wells }: Props) {
  const activeWell = wells.find((well) => well.well_id === activeWellId)
  return <div className="rounded-[6px] border border-[#1E2530] bg-[#0F1117] p-3 text-xs text-slate-400">
    <p className="uppercase tracking-widest text-slate-500">Scope Preview</p>
    <p className="mt-2 text-slate-200">{activeWell?.well_name ?? 'No active well selected'}</p>
    <p className="mt-1">Output ready: {output ? 'yes' : 'no'} · Consumer config: {computeConfig ? 'attached' : 'none'}</p>
    <pre className="mt-2 overflow-x-auto rounded bg-[#0D1117] p-2 text-[10px] text-slate-500">{JSON.stringify(config, null, 2)}</pre>
  </div>
}
