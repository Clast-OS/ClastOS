import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { listUserNodes, warmUserNode } from '../../features/user-nodes/api'
import { getCachedUserNode } from '../../features/user-nodes/userNodeRegistryCache'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import type { Well } from '../../features/project-browser/types'
import { useWorkflowStore } from '../../stores/workflowStore'
import { runWorkflow } from '../runWorkflow'
import { runUserNodeFromScope } from '../runUserNodeFromScope'
import type { OutputConfig } from '../types'
import { WorkflowOutputConfigSection } from '../../plots/workflow/WorkflowOutputConfigSection'
import { WorkflowPropertiesTabs } from '../../plots/workflow/WorkflowPropertiesTabs'
import { UserNodeParamGroups } from './UserNodeParamGroups'
import { UserNodeEndpointPreview } from './UserNodeEndpointPreview'
import { UserNodeScopePreview } from './UserNodeScopePreview'
import { defaultMethod, groupedParams, userNodeInputs, userNodeMethodParam, userNodeMethods, userNodeOutputs, userNodeParams } from './userNodePropertiesModel'
import { getUserNodeEndpointDescriptor } from './userNodeEndpointConfig'

interface Props { workflowId: string; nodeId: string; type: string; config: Record<string, unknown>; outputConfig: OutputConfig; wells: Well[]; onChangeOutput: (config: OutputConfig) => void }
type AutoRunMode = 'debounced' | 'immediate'
const AUTO_RUN_DEBOUNCE_MS = 90

export function UserNodeWorkflowProperties(props: Props) {
  const userNodeId = props.type.slice('user_node:'.length)
  const [record, setRecord] = useState(() => getCachedUserNode(userNodeId) ?? null)
  const [activeTab, setActiveTab] = useState<'config' | 'save'>('config')
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const [running, setRunning] = useState(false)
  const autoRun = props.config.autoRun === true
  const autoRunTimer = useRef<number | null>(null)
  const runningRef = useRef(false)
  const pendingAutoRun = useRef(false)
  const warmedNodeId = useRef<string | null>(null)
  useEffect(() => {
    let alive = true
    void listUserNodes()
      .then((nodes) => {
        if (!alive) return
        setRecord(nodes.find((node) => node.id === userNodeId) ?? null)
      })
      .catch(() => undefined)
    return () => { alive = false }
  }, [userNodeId])
  useEffect(() => {
    if (!record || warmedNodeId.current === userNodeId) return
    warmedNodeId.current = userNodeId
    void warmUserNode(userNodeId).catch(() => undefined)
  }, [record, userNodeId])
  useEffect(() => {
    if (autoRun || autoRunTimer.current == null) return
    window.clearTimeout(autoRunTimer.current)
    autoRunTimer.current = null
  }, [autoRun])
  useEffect(() => () => {
    if (autoRunTimer.current != null) window.clearTimeout(autoRunTimer.current)
  }, [])
  const methods = useMemo(() => record ? userNodeMethods(record) : [], [record])
  const params = paramsObject(props.config)
  const selected = methodValue(props.config, record, params)
  const executeNode = useCallback(async () => {
    if (await runUserNodeFromScope(props.workflowId, props.nodeId)) return
    await runWorkflow(props.workflowId, props.nodeId)
  }, [props.nodeId, props.workflowId])
  const runNode = useCallback(() => {
    if (runningRef.current) {
      pendingAutoRun.current = true
      return
    }
    runningRef.current = true
    setRunning(true)
    void executeNode().finally(() => {
      runningRef.current = false
      setRunning(false)
      if (!pendingAutoRun.current) return
      pendingAutoRun.current = false
      window.setTimeout(runNode, 0)
    })
  }, [executeNode])
  const scheduleAutoRun = useCallback((mode: AutoRunMode) => {
    if (!autoRun) return
    if (autoRunTimer.current != null) window.clearTimeout(autoRunTimer.current)
    autoRunTimer.current = window.setTimeout(() => {
      autoRunTimer.current = null
      runNode()
    }, mode === 'immediate' ? 0 : AUTO_RUN_DEBOUNCE_MS)
  }, [autoRun, runNode])
  const patch = useCallback((next: Record<string, unknown>, autoRunMode?: AutoRunMode) => {
    updateNodeConfig(props.workflowId, props.nodeId, { ...props.config, ...next })
    if (autoRunMode) scheduleAutoRun(autoRunMode)
  }, [props.config, props.nodeId, props.workflowId, scheduleAutoRun, updateNodeConfig])
  const patchParams = useCallback((next: Record<string, unknown>) => patch({ params: { ...params, ...next } }, 'immediate'), [params, patch])
  const patchParam = useCallback((id: string, value: unknown, autoRunMode: AutoRunMode) => patch({ params: { ...params, [id]: value } }, autoRunMode), [params, patch])
  useEffect(() => {
    if (!record) return
    const next = sanitizeParams(record, params)
    if (sameParams(next, params)) return
    updateNodeConfig(props.workflowId, props.nodeId, {
      ...props.config,
      params: next,
    })
  }, [params, props.config, props.nodeId, props.workflowId, record, updateNodeConfig])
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
      <Header title={title} autoRun={autoRun} running={running} onRun={runNode} onToggleAutoRun={(value) => patch({ autoRun: value })} />
      {hasMethod && <label className="space-y-1 text-[11px] font-medium uppercase text-slate-300"><span>Method</span><select className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" value={selected ?? ''} onChange={(event) => patchMethod(event.target.value, record, params, patch)}>{methods.map((method) => <option key={method.id} value={method.id}>{method.label}</option>)}</select></label>}
      <UserNodeParamGroups groups={groupedParams(modelParams, inputs)} params={params} onChange={patchParam} empty="No method-specific parameters" />
      {endpoint
        ? <UserNodeEndpointPreview workflowId={props.workflowId} nodeId={props.nodeId} node={record} descriptor={endpoint} methods={methods} selectedMethod={selected} values={params} onChange={patchParams} />
        : <UserNodeScopePreview workflowId={props.workflowId} nodeId={props.nodeId} methods={methods} selectedMethod={selected} params={modelParams} values={params} />}
    </div>}
  </div>
}

function Header({ title, autoRun, running, onRun, onToggleAutoRun }: { title: string; autoRun: boolean; running: boolean; onRun: () => void; onToggleAutoRun: (value: boolean) => void }) {
  return <div className="flex items-center justify-between gap-3"><p className="text-xs uppercase tracking-normal text-slate-500">{title}</p><div className="flex items-center gap-3"><label className="flex items-center gap-2 text-xs font-medium text-slate-300"><input type="checkbox" checked={autoRun} onChange={(event) => onToggleAutoRun(event.target.checked)} className="rounded border border-elevated bg-base" />Auto-run</label><button type="button" disabled={running} onClick={onRun} className="flex items-center gap-2 rounded-[6px] bg-accentColor px-4 py-2 text-sm font-medium text-white disabled:opacity-60"><Play size={14} />{running ? 'Running' : 'Run module'}</button></div></div>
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

function patchMethod(value: string, record: UserNodeRecord, params: Record<string, unknown>, patch: (next: Record<string, unknown>, autoRunMode?: AutoRunMode) => void) {
  const param = userNodeMethodParam(record)
  patch({ method: value, params: { ...params, ...(param ? { [param.id]: value } : { method: value }) } }, 'immediate')
}

function panelTitle(record: UserNodeRecord) {
  const base = record.category === 'User' ? record.name : record.category
  return base.split(/\s+from\s+/i)[0]?.trim().toUpperCase() || 'USER NODE'
}

function sanitizeParams(record: UserNodeRecord, params: Record<string, unknown>) {
  const endpoint = getUserNodeEndpointDescriptor(record)
  const allowed = new Set([...userNodeParams(record).map((param) => param.id), ...Array.from(endpoint?.hiddenIds ?? []), 'endpoint_overrides'])
  return Object.fromEntries(Object.entries(params).filter(([key]) => allowed.has(key)))
}

function sameParams(left: Record<string, unknown>, right: Record<string, unknown>) {
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  return leftKeys.length === rightKeys.length && leftKeys.every((key) => left[key] === right[key])
}
