import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { listUserNodes, warmUserNode } from '../../../user-nodes/api'
import { getCachedUserNode } from '../../../user-nodes/userNodeRegistryCache'
import type { UserNodeRecord } from '../../../user-nodes/types'
import { launchUserNodeCrossplots } from '../../../user-nodes/userNodeCrossplot'
import { launchUserNodeHistograms } from '../../../user-nodes/userNodeHistogram'
import { launchUserNodeWellCanvas } from '../../../user-nodes/userNodeWellCanvas'
import type { Well } from '../../../project-browser/types'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { runUserNodeFromScope, workflowScopedLaunchRequest } from '../runUserNodeFromScope'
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
  const [record, setRecord] = useState(() => getCachedUserNode(userNodeId) ?? null)
  const [activeTab, setActiveTab] = useState<'config' | 'save'>('config')
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const setNodeCanvasId = useWorkflowStore((s) => s.setNodeCanvasId)
  const [running, setRunning] = useState(false)
  const [launching, setLaunching] = useState(false)
  const [launchError, setLaunchError] = useState<string | null>(null)
  const autoRun = props.config.autoRun === true
  const launchWellCanvas = props.config.launchWellCanvas === true
  const launchHistogram = props.config.launchHistogram === true
  const launchCrossplot = props.config.launchCrossplot === true
  const autoRunTimer = useRef<number | null>(null)
  const runningRef = useRef(false)
  const pendingAutoRun = useRef(false)
  const pendingLaunchOnRun = useRef(false)
  const pendingHistogramLaunchOnRun = useRef(false)
  const pendingCrossplotLaunchOnRun = useRef(false)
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
  const launchCanvasFromCurrentNode = useCallback(async () => {
    if (!record) throw new Error('Could not build a Well Canvas from this workflow node yet.')
    const request = workflowScopedLaunchRequest(props.workflowId, props.nodeId)
    if (!request) throw new Error('Could not build a Well Canvas from this workflow node yet.')
    const node = useWorkflowStore.getState().getNode(props.workflowId, props.nodeId)
    const canvasId = await launchUserNodeWellCanvas({ ...request, node: record, reuseCanvasId: node?.canvasId ?? null })
    setNodeCanvasId(props.workflowId, props.nodeId, canvasId)
  }, [props.nodeId, props.workflowId, record, setNodeCanvasId])
  const launchHistogramFromCurrentNode = useCallback(async () => {
    if (!record) throw new Error('Could not build a Histogram from this workflow node yet.')
    const request = workflowScopedLaunchRequest(props.workflowId, props.nodeId)
    if (!request) throw new Error('Could not build a Histogram from this workflow node yet.')
    const node = useWorkflowStore.getState().getNode(props.workflowId, props.nodeId)
    const reuseDocumentIds = Array.isArray(node?.config.userNodeHistogramDocumentIds)
      ? node.config.userNodeHistogramDocumentIds.filter((item): item is string => typeof item === 'string')
      : []
    const documentIds = await launchUserNodeHistograms({ ...request, node: record, reuseDocumentIds })
    const nextNode = useWorkflowStore.getState().getNode(props.workflowId, props.nodeId)
    if (documentIds.length > 0 && nextNode) {
      updateNodeConfig(props.workflowId, props.nodeId, { ...nextNode.config, userNodeHistogramDocumentIds: documentIds })
    }
  }, [props.nodeId, props.workflowId, record, updateNodeConfig])
  const launchCrossplotFromCurrentNode = useCallback(async () => {
    if (!record) throw new Error('Could not build a Crossplot from this workflow node yet.')
    const request = workflowScopedLaunchRequest(props.workflowId, props.nodeId)
    if (!request) throw new Error('Could not build a Crossplot from this workflow node yet.')
    const node = useWorkflowStore.getState().getNode(props.workflowId, props.nodeId)
    const reuseDocumentId = typeof node?.config.userNodeCrossplotDocumentId === 'string' ? node.config.userNodeCrossplotDocumentId : null
    const documentId = await launchUserNodeCrossplots({ ...request, node: record, reuseDocumentId })
    const nextNode = useWorkflowStore.getState().getNode(props.workflowId, props.nodeId)
    if (documentId && nextNode) {
      updateNodeConfig(props.workflowId, props.nodeId, { ...nextNode.config, userNodeCrossplotDocumentId: documentId })
    }
  }, [props.nodeId, props.workflowId, record, updateNodeConfig])
  const runNode = useCallback((shouldLaunchCanvas: boolean, shouldLaunchHistogram: boolean, shouldLaunchCrossplot: boolean) => {
    if (runningRef.current) {
      pendingAutoRun.current = true
      pendingLaunchOnRun.current = pendingLaunchOnRun.current || shouldLaunchCanvas
      pendingHistogramLaunchOnRun.current = pendingHistogramLaunchOnRun.current || shouldLaunchHistogram
      pendingCrossplotLaunchOnRun.current = pendingCrossplotLaunchOnRun.current || shouldLaunchCrossplot
      return
    }
    runningRef.current = true
    setRunning(true)
    setLaunchError(null)
    void executeNode()
      .then(async () => {
        if (!shouldLaunchCanvas && !shouldLaunchHistogram && !shouldLaunchCrossplot) return
        setLaunching(true)
        try {
          if (shouldLaunchCanvas) await launchCanvasFromCurrentNode()
          if (shouldLaunchHistogram) await launchHistogramFromCurrentNode()
          if (shouldLaunchCrossplot) await launchCrossplotFromCurrentNode()
        } finally {
          setLaunching(false)
        }
      })
      .catch((error: unknown) => {
        if (!shouldLaunchCanvas && !shouldLaunchHistogram && !shouldLaunchCrossplot) return
        setLaunchError(error instanceof Error ? error.message : 'Could not launch the selected analysis view.')
      })
      .finally(() => {
        runningRef.current = false
        setRunning(false)
        if (!pendingAutoRun.current) return
        const nextLaunch = pendingLaunchOnRun.current
        const nextHistogramLaunch = pendingHistogramLaunchOnRun.current
        const nextCrossplotLaunch = pendingCrossplotLaunchOnRun.current
        pendingAutoRun.current = false
        pendingLaunchOnRun.current = false
        pendingHistogramLaunchOnRun.current = false
        pendingCrossplotLaunchOnRun.current = false
        window.setTimeout(() => runNode(nextLaunch, nextHistogramLaunch, nextCrossplotLaunch), 0)
      })
  }, [executeNode, launchCanvasFromCurrentNode, launchHistogramFromCurrentNode, launchCrossplotFromCurrentNode])
  const scheduleAutoRun = useCallback((mode: AutoRunMode) => {
    if (!autoRun) return
    if (autoRunTimer.current != null) window.clearTimeout(autoRunTimer.current)
    autoRunTimer.current = window.setTimeout(() => {
      autoRunTimer.current = null
      runNode(false, false, false)
    }, mode === 'immediate' ? 0 : AUTO_RUN_DEBOUNCE_MS)
  }, [autoRun, runNode])
  const patch = useCallback((next: Record<string, unknown>, autoRunMode?: AutoRunMode) => {
    updateNodeConfig(props.workflowId, props.nodeId, { ...props.config, ...next })
    if (autoRunMode) scheduleAutoRun(autoRunMode)
  }, [props.config, props.nodeId, props.workflowId, scheduleAutoRun, updateNodeConfig])
  const patchParams = useCallback((next: Record<string, unknown>) => patch({ params: { ...params, ...next } }, 'immediate'), [params, patch])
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
  const outputs = userNodeOutputs(record)
  const methodParam = userNodeMethodParam(record)
  const modelParams = userNodeParams(record).filter((param) => param.id !== methodParam?.id && !endpoint?.hiddenIds.has(param.id))
  const curveName = outputs.find((output) => output.type === 'Curve')?.label ?? record.name
  const supportsCanvasLaunch = outputs.some((output) => output.type === 'Curve')
  const supportsHistogramLaunch = supportsCanvasLaunch && record.inputs.some((input) => (
    input.type === 'Curve' &&
    record.params.some((param) => param.type === 'number' && param.scope === `input:${input.id}`)
  ))
  const curveInputsWithEndpointParams = record.inputs.filter((input) => (
    input.type === 'Curve' &&
    record.params.some((param) => param.type === 'number' && param.scope === `input:${input.id}`)
  ))
  const supportsCrossplotLaunch = supportsCanvasLaunch && curveInputsWithEndpointParams.length >= 2
  const datasetOptions = Array.from(new Set(props.wells.flatMap((well) => well.datasets.map((dataset) => dataset.name)))).sort()
  const title = panelTitle(record)
  return <div className="space-y-3">
    <WorkflowPropertiesTabs activeTab={activeTab} onChange={setActiveTab} configLabel="Models" saveLabel="Config" />
    {activeTab === 'save' && outputs.some((output) => output.type === 'Curve') && <WorkflowOutputConfigSection value={props.outputConfig} onChange={props.onChangeOutput} datasetOptions={datasetOptions} curveName={String(props.config.curveName ?? curveName)} writeEnabled={props.config.writeEnabled !== false} onChangeCurveName={(value) => patch({ curveName: value })} onChangeWriteEnabled={(value) => patch({ writeEnabled: value })} />}
    {activeTab === 'config' && <div className="space-y-4 rounded-[6px] border border-elevated bg-base p-4">
      <Header
        title={title}
        autoRun={autoRun}
        launchWellCanvas={launchWellCanvas}
        launchHistogram={launchHistogram}
        launchCrossplot={launchCrossplot}
        running={running}
        launching={launching}
        showWellCanvas={supportsCanvasLaunch}
        showHistogram={supportsHistogramLaunch}
        showCrossplot={supportsCrossplotLaunch}
        onRun={() => runNode(launchWellCanvas, launchHistogram, launchCrossplot)}
        onToggleAutoRun={(value) => patch({ autoRun: value })}
        onToggleLaunchWellCanvas={(value) => patch({ launchWellCanvas: value })}
        onToggleLaunchHistogram={(value) => patch({ launchHistogram: value })}
        onToggleLaunchCrossplot={(value) => patch({ launchCrossplot: value })}
      />
      {hasMethod && <label className="space-y-1 text-[11px] font-medium uppercase text-slate-300"><span>Method</span><select className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1.5 text-[13px] font-medium text-slate-200" value={selected ?? ''} onChange={(event) => patchMethod(event.target.value, record, params, patch)}>{methods.map((method) => <option key={method.id} value={method.id}>{method.label}</option>)}</select></label>}
      {endpoint
        ? <UserNodeEndpointPreview workflowId={props.workflowId} nodeId={props.nodeId} node={record} descriptor={endpoint} methods={methods} selectedMethod={selected} values={params} onChange={patchParams} />
        : <UserNodeScopePreview workflowId={props.workflowId} nodeId={props.nodeId} node={record} methods={methods} selectedMethod={selected} params={modelParams} values={params} onChange={patchParams} />}
      {launchError ? <p className="text-sm text-red-300">{launchError}</p> : null}
    </div>}
  </div>
}

function Header({ title, autoRun, launchWellCanvas, launchHistogram, launchCrossplot, running, launching, showWellCanvas, showHistogram, showCrossplot, onRun, onToggleAutoRun, onToggleLaunchWellCanvas, onToggleLaunchHistogram, onToggleLaunchCrossplot }: { title: string; autoRun: boolean; launchWellCanvas: boolean; launchHistogram: boolean; launchCrossplot: boolean; running: boolean; launching: boolean; showWellCanvas: boolean; showHistogram: boolean; showCrossplot: boolean; onRun: () => void; onToggleAutoRun: (value: boolean) => void; onToggleLaunchWellCanvas: (value: boolean) => void; onToggleLaunchHistogram: (value: boolean) => void; onToggleLaunchCrossplot: (value: boolean) => void }) {
  return <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
    <p className="shrink-0 pt-2 text-xs uppercase tracking-normal text-slate-500">{title}</p>
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-start gap-x-4 gap-y-2 md:justify-end">
      <HeaderCheckbox checked={autoRun} label="Auto-run" onChange={onToggleAutoRun} />
      {showWellCanvas ? <HeaderCheckbox checked={launchWellCanvas} label="Well canvas" onChange={onToggleLaunchWellCanvas} /> : null}
      {showHistogram ? <HeaderCheckbox checked={launchHistogram} label="Histogram" onChange={onToggleLaunchHistogram} /> : null}
      {showCrossplot ? <HeaderCheckbox checked={launchCrossplot} label="Crossplot" onChange={onToggleLaunchCrossplot} /> : null}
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
