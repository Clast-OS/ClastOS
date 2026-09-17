import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { listUserNodes, warmUserNode } from '../../../user-nodes/api'
import { getCachedUserNode } from '../../../user-nodes/userNodeRegistryCache'
import type { UserNodeRecord } from '../../../user-nodes/types'
import { USER_NODE_VIEWS, availableUserNodeViews, launchWorkflowUserNodeViews, type UserNodeViewKey } from './userNodeViewLaunch'
import type { Well } from '../../../project-browser/types'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { runUserNodeFromScope } from '../runUserNodeFromScope'
import type { OutputConfig } from '../types'
import { WorkflowOutputConfigSection } from '../../panels/WorkflowOutputConfigSection'
import { WorkflowPropertiesTabs } from '../../panels/WorkflowPropertiesTabs'
import { UserNodeEndpointPreview } from './UserNodeEndpointPreview'
import { UserNodeScopePreview } from './UserNodeScopePreview'
import { defaultMethod, userNodeMethodParam, userNodeMethods, userNodeOutputs, userNodeParams } from './userNodePropertiesModel'
import { getUserNodeEndpointDescriptor } from './userNodeEndpointConfig'

interface Props { workflowId: string; nodeId: string; type: string; config: Record<string, unknown>; outputConfig: OutputConfig; wells: Well[]; onChangeOutput: (config: OutputConfig) => void }
type AutoRunMode = 'debounced' | 'immediate'
const AUTO_RUN_DEBOUNCE_MS = 90

export function UserNodeWorkflowProperties(props: Props) {
  const userNodeId = props.type.slice('user_node:'.length)
  const [loadedContract, setLoadedContract] = useState<{ id: string; record: UserNodeRecord | null } | null>(null)
  const record = loadedContract?.id === userNodeId ? loadedContract.record : getCachedUserNode(userNodeId) ?? null
  const [activeTab, setActiveTab] = useState<'config' | 'save'>('config')
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const [running, setRunning] = useState(false)
  const [launching, setLaunching] = useState(false)
  const [launchError, setLaunchError] = useState<string | null>(null)
  const autoRun = props.config.autoRun === true
  const selectedViews = USER_NODE_VIEWS.filter((view) => props.config[view.key] === true).map((view) => view.key)
  const autoRunTimer = useRef<number | null>(null)
  const runningRef = useRef(false)
  const pendingRun = useRef<Set<UserNodeViewKey> | null>(null)
  const warmedNodeId = useRef<string | null>(null)
  useEffect(() => {
    let alive = true
    void listUserNodes()
      .then((nodes) => {
        if (!alive) return
        setLoadedContract({ id: userNodeId, record: nodes.find((node) => node.id === userNodeId) ?? null })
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
  const runNode = useCallback((views: UserNodeViewKey[] = []) => {
    if (runningRef.current) {
      pendingRun.current = new Set([...(pendingRun.current ?? []), ...views])
      return
    }
    runningRef.current = true
    setRunning(true)
    setLaunchError(null)
    void executeNode()
      .then(async () => {
        if (views.length === 0) return
        setLaunching(true)
        try {
          await launchWorkflowUserNodeViews(props.workflowId, props.nodeId, record, views)
        } finally {
          setLaunching(false)
        }
      })
      .catch((error: unknown) => {
        if (views.length === 0) return
        setLaunchError(error instanceof Error ? error.message : 'Could not launch the selected analysis view.')
      })
      .finally(() => {
        runningRef.current = false
        setRunning(false)
        if (!pendingRun.current) return
        const nextViews = [...pendingRun.current]
        pendingRun.current = null
        window.setTimeout(() => runNode(nextViews), 0)
      })
  }, [executeNode, props.workflowId, props.nodeId, record])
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
  useEffect(() => {
    if (!record || loadedContract?.id !== userNodeId) return
    const next = sanitizeParams(record, params)
    if (sameParams(next, params)) return
    updateNodeConfig(props.workflowId, props.nodeId, {
      ...props.config,
      params: next,
    })
  }, [loadedContract, params, props.config, props.nodeId, props.workflowId, record, updateNodeConfig, userNodeId])
  if (!record) return <p className="text-xs text-slate-500">Loading user node contract...</p>
  const hasMethod = methods.length > 0
  const endpoint = getUserNodeEndpointDescriptor(record)
  const outputs = userNodeOutputs(record)
  const methodParam = userNodeMethodParam(record)
  const modelParams = userNodeParams(record).filter((param) => param.id !== methodParam?.id && !endpoint?.hiddenIds.has(param.id))
  const curveName = outputs.find((output) => output.type === 'Curve')?.label ?? record.name
  const views = availableUserNodeViews(record)
  const datasetOptions = Array.from(new Set(props.wells.flatMap((well) => well.datasets.map((dataset) => dataset.name)))).sort()
  const title = panelTitle(record)
  return <div className="space-y-3">
    <WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} configLabel="Models" saveLabel="Config" />
    {activeTab === 'save' && outputs.some((output) => output.type === 'Curve') && <WorkflowOutputConfigSection value={props.outputConfig} onChange={props.onChangeOutput} datasetOptions={datasetOptions} curveName={String(props.config.curveName ?? curveName)} writeEnabled={props.config.writeEnabled !== false} onChangeCurveName={(value) => patch({ curveName: value })} onChangeWriteEnabled={(value) => patch({ writeEnabled: value })} />}
    {activeTab === 'config' && <div className="space-y-4 rounded-[6px] border border-elevated bg-base p-4">
      <Header
        title={title}
        autoRun={autoRun}
        running={running}
        launching={launching}
        views={views}
        selectedViews={selectedViews}
        onRun={() => runNode(selectedViews)}
        onToggleAutoRun={(value) => patch({ autoRun: value })}
        onToggleView={(key, value) => patch({ [key]: value })}
      />
      {hasMethod && <label className="space-y-1 text-[11px] font-medium uppercase text-slate-300"><span>Method</span><select className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" value={selected ?? ''} onChange={(event) => patchMethod(event.target.value, record, params, patch)}>{methods.map((method) => <option key={method.id} value={method.id}>{method.label}</option>)}</select></label>}
      {endpoint
        ? <UserNodeEndpointPreview workflowId={props.workflowId} nodeId={props.nodeId} node={record} descriptor={endpoint} methods={methods} selectedMethod={selected} values={params} onChange={patchParams} />
        : <UserNodeScopePreview workflowId={props.workflowId} nodeId={props.nodeId} node={record} methods={methods} selectedMethod={selected} params={modelParams} values={params} onChange={patchParams} />}
      {launchError ? <p className="text-sm text-red-300">{launchError}</p> : null}
    </div>}
  </div>
}

interface HeaderProps {
  title: string
  autoRun: boolean
  running: boolean
  launching: boolean
  views: ReturnType<typeof availableUserNodeViews>
  selectedViews: UserNodeViewKey[]
  onRun: () => void
  onToggleAutoRun: (value: boolean) => void
  onToggleView: (key: UserNodeViewKey, value: boolean) => void
}

function Header({ title, autoRun, running, launching, views, selectedViews, onRun, onToggleAutoRun, onToggleView }: HeaderProps) {
  return <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
    <p className="shrink-0 pt-2 text-xs uppercase tracking-normal text-slate-500">{title}</p>
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-start gap-x-4 gap-y-2 md:justify-end">
      <HeaderCheckbox checked={autoRun} label="Auto-run" onChange={onToggleAutoRun} />
      {views.map((view) => <HeaderCheckbox key={view.key} checked={selectedViews.includes(view.key)} label={view.label} onChange={(value) => onToggleView(view.key, value)} />)}
      <button type="button" disabled={running || launching} onClick={onRun} className="ml-auto flex shrink-0 items-center gap-2 rounded-[6px] bg-accentColor px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        <Play size={14} />{running ? 'Running' : launching ? 'Opening View' : 'Run module'}
      </button>
    </div>
  </div>
}

function HeaderCheckbox({ checked, label, onChange }: { checked: boolean; label: string; onChange: (value: boolean) => void }) {
  return <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs font-medium text-slate-300">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="rounded border border-elevated bg-base" />
    {label}
  </label>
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
  const numericIds = userNodeParams(record).flatMap((param) => param.type === 'number' ? [`${param.id}_source`, `${param.id}_manual`] : [])
  const allowed = new Set([...userNodeParams(record).map((param) => param.id), ...numericIds, ...Array.from(endpoint?.hiddenIds ?? []), 'endpoint_overrides'])
  return Object.fromEntries(Object.entries(params).filter(([key]) => allowed.has(key)))
}

function sameParams(left: Record<string, unknown>, right: Record<string, unknown>) {
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  return leftKeys.length === rightKeys.length && leftKeys.every((key) => left[key] === right[key])
}
