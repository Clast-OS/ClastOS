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
import { UserNodeParamControl } from './UserNodeParamControl'
import { defaultMethod, groupedParams, paramsForTab, userNodeInputs, userNodeMethodParam, userNodeMethods, userNodeOutputs } from './userNodePropertiesModel'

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
  const patchParam = (id: string, value: unknown) => patch({ params: { ...params, [id]: value } })
  if (!record) return <p className="text-xs text-slate-500">Loading user node contract...</p>
  const hasMethod = methods.length > 0
  const inputs = userNodeInputs(record)
  const outputs = userNodeOutputs(record)
  const configParams = paramsForTab(record, selected, 'config')
  const modelParams = paramsForTab(record, selected, 'models')
  const curveName = outputs.find((output) => output.type === 'Curve')?.label ?? record.name
  const datasetOptions = Array.from(new Set(props.wells.flatMap((well) => well.datasets.map((dataset) => dataset.name)))).sort()
  const title = (record.category === 'User' ? record.name : record.category).toUpperCase()
  return <div className="space-y-3">
    <WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} configLabel="Models" saveLabel="Config" />
    {activeTab === 'save' && <div className="space-y-4">
      <ParamGroups groups={groupedParams(configParams, inputs)} params={params} onChange={patchParam} />
      {outputs.some((output) => output.type === 'Curve') && <WorkflowOutputConfigSection value={props.outputConfig} onChange={props.onChangeOutput} datasetOptions={datasetOptions} curveName={String(props.config.curveName ?? curveName)} writeEnabled={props.config.writeEnabled !== false} onChangeCurveName={(value) => patch({ curveName: value })} onChangeWriteEnabled={(value) => patch({ writeEnabled: value })} />}
    </div>}
    {activeTab === 'config' && <div className="space-y-4 rounded-[6px] border border-elevated bg-base p-4">
      <Header title={title} running={running} onRun={() => { setRunning(true); void runWorkflow(props.workflowId).finally(() => setRunning(false)) }} />
      <label className="space-y-2 text-sm font-medium text-slate-300"><span>Method</span><select disabled={!hasMethod} className="w-full rounded-[6px] border border-elevated bg-base px-3 py-2 text-sm text-slate-200 disabled:cursor-not-allowed disabled:opacity-50" value={hasMethod ? selected ?? '' : ''} onChange={(event) => patchMethod(event.target.value, record, params, patch)}>{hasMethod ? methods.map((method) => <option key={method.id} value={method.id}>{method.label}</option>) : <option value="">No method declared</option>}</select></label>
      <ParamGroups groups={groupedParams(modelParams, inputs)} params={params} onChange={patchParam} empty="No method-specific parameters" />
    </div>}
  </div>
}

function Header({ title, running, onRun }: { title: string; running: boolean; onRun: () => void }) {
  return <div className="flex items-center justify-between gap-3"><p className="text-xs uppercase tracking-[0.24em] text-slate-500">{title}</p><button type="button" disabled={running} onClick={onRun} className="flex items-center gap-2 rounded-[6px] bg-accentColor px-4 py-2 text-sm font-medium text-white disabled:opacity-60"><Play size={14} />{running ? 'Running' : 'Run module'}</button></div>
}

function ParamGroups({ groups, params, onChange, empty }: { groups: Map<string, ReturnType<typeof paramsForTab>>, params: Record<string, unknown>, onChange: (id: string, value: unknown) => void, empty?: string }) {
  if (groups.size === 0) return empty ? <p className="text-xs text-slate-500">{empty}</p> : null
  return <>{Array.from(groups, ([label, items]) => <div key={label} className="space-y-3"><p className="text-xs uppercase tracking-[0.24em] text-slate-500">{label}</p><div className="grid grid-cols-2 gap-3">{items.map((param) => <UserNodeParamControl key={param.id} param={param} value={params[param.id] ?? param.default ?? null} onChange={(value) => onChange(param.id, value)} />)}</div></div>)}</>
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
