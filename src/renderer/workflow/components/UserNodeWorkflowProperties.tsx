import { useEffect, useMemo, useState } from 'react'
import { Play } from 'lucide-react'
import { listUserNodes } from '../../features/user-nodes/api'
import { getCachedUserNode } from '../../features/user-nodes/userNodeRegistryCache'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import type { Well } from '../../features/project-browser/types'
import { useWorkflowStore } from '../../stores/workflowStore'
import { runWorkflow } from '../runWorkflow'
import type { OutputConfig } from '../types'
import { WorkflowOutputConfigSection } from '../../plots/workflow/WorkflowOutputConfigSection'
import { WorkflowPropertiesTabs } from '../../plots/workflow/WorkflowPropertiesTabs'
import { UserNodeParamGroups } from './UserNodeParamGroups'
import { UserNodeEndpointPreview } from './UserNodeEndpointPreview'
import { UserNodeScopePreview } from './UserNodeScopePreview'
import { defaultMethod, groupedParams, userNodeInputs, userNodeMethodParam, userNodeMethods, userNodeOutputs, userNodeParams } from './userNodePropertiesModel'
import { getUserNodeEndpointDescriptor } from './userNodeEndpointConfig'

interface Props { workflowId: string; nodeId: string; type: string; config: Record<string, unknown>; outputConfig: OutputConfig; wells: Well[]; onChangeOutput: (config: OutputConfig) => void }

export function UserNodeWorkflowProperties(props: Props) {
  const userNodeId = props.type.slice('user_node:'.length)
  const [record, setRecord] = useState(() => getCachedUserNode(userNodeId) ?? null)
  const [activeTab, setActiveTab] = useState<'config' | 'save'>('config')
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (record) return
    void listUserNodes().then((nodes) => setRecord(nodes.find((node) => node.id === userNodeId) ?? null))
  }, [record, userNodeId])
  const methods = useMemo(() => record ? userNodeMethods(record) : [], [record])
  const params = paramsObject(props.config)
  const selected = methodValue(props.config, record, params)
  const patch = (next: Record<string, unknown>) => updateNodeConfig(props.workflowId, props.nodeId, { ...props.config, ...next })
  const patchParams = (next: Record<string, unknown>) => patch({ params: { ...params, ...next } })
  const patchParam = (id: string, value: unknown) => patch({ params: { ...params, [id]: value } })
  if (!record) return <p className="text-xs text-slate-500">Loading user node contract...</p>
  const hasMethod = methods.length > 0
  const endpoint = getUserNodeEndpointDescriptor(record)
  const inputs = userNodeInputs(record)
  const outputs = userNodeOutputs(record)
  const methodParam = userNodeMethodParam(record)
  const modelParams = userNodeParams(record).filter((param) => param.id !== methodParam?.id && !endpoint?.hiddenIds.has(param.id))
  const curveName = outputs.find((output) => output.type === 'Curve')?.label ?? record.name
  const datasetOptions = Array.from(new Set(props.wells.flatMap((well) => well.datasets.map((dataset) => dataset.name)))).sort()
  const title = panelTitle(record)
  return <div className="space-y-3">
    <WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} configLabel="Models" saveLabel="Config" />
    {activeTab === 'save' && outputs.some((output) => output.type === 'Curve') && <WorkflowOutputConfigSection value={props.outputConfig} onChange={props.onChangeOutput} datasetOptions={datasetOptions} curveName={String(props.config.curveName ?? curveName)} writeEnabled={props.config.writeEnabled !== false} onChangeCurveName={(value) => patch({ curveName: value })} onChangeWriteEnabled={(value) => patch({ writeEnabled: value })} />}
    {activeTab === 'config' && <div className="space-y-4 rounded-[6px] border border-elevated bg-base p-4">
      <Header title={title} running={running} onRun={() => { setRunning(true); void runWorkflow(props.workflowId, props.nodeId).finally(() => setRunning(false)) }} />
      {hasMethod && <label className="space-y-1 text-[11px] font-medium uppercase text-slate-300"><span>Method</span><select className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" value={selected ?? ''} onChange={(event) => patchMethod(event.target.value, record, params, patch)}>{methods.map((method) => <option key={method.id} value={method.id}>{method.label}</option>)}</select></label>}
      <UserNodeParamGroups groups={groupedParams(modelParams, inputs)} params={params} onChange={patchParam} empty="No method-specific parameters" />
      {endpoint
        ? <UserNodeEndpointPreview workflowId={props.workflowId} nodeId={props.nodeId} node={record} descriptor={endpoint} methods={methods} selectedMethod={selected} values={params} onChange={patchParams} />
        : <UserNodeScopePreview workflowId={props.workflowId} nodeId={props.nodeId} methods={methods} selectedMethod={selected} params={modelParams} values={params} />}
    </div>}
  </div>
}

function Header({ title, running, onRun }: { title: string; running: boolean; onRun: () => void }) {
  return <div className="flex items-center justify-between gap-3"><p className="text-xs uppercase tracking-normal text-slate-500">{title}</p><button type="button" disabled={running} onClick={onRun} className="flex items-center gap-2 rounded-[6px] bg-accentColor px-4 py-2 text-sm font-medium text-white disabled:opacity-60"><Play size={14} />{running ? 'Running' : 'Run module'}</button></div>
}

function paramsObject(config: Record<string, unknown>) {
  return typeof config.params === 'object' && config.params ? config.params as Record<string, unknown> : {}
}

function methodValue(config: Record<string, unknown>, record: UserNodeRecord | null, params: Record<string, unknown>) {
  const methodParam = record ? userNodeMethodParam(record) : null
  if (typeof config.method === 'string') return config.method
  if (methodParam && typeof params[methodParam.id] === 'string') return String(params[methodParam.id])
  return record ? defaultMethod(record) : null
}

function patchMethod(value: string, record: UserNodeRecord, params: Record<string, unknown>, patch: (next: Record<string, unknown>) => void) {
  const param = userNodeMethodParam(record)
  patch({ method: value, params: { ...params, ...(param ? { [param.id]: value } : { method: value }) } })
}

function panelTitle(record: UserNodeRecord) {
  const base = record.category === 'User' ? record.name : record.category
  return base.split(/\s+from\s+/i)[0]?.trim().toUpperCase() || 'USER NODE'
}
