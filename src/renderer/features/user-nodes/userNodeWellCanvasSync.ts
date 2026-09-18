import { useEffect, useRef } from 'react'
import type { CanvasDocument } from '../canvas-engine/models'
import { useCanvasStore } from '../../stores/canvasStore'
import { useWorkflowStore } from '../workflow/store'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'
import { runAndPersistUserNode, runScopedAndPersistUserNode } from './api'
import { publishCanvasPreviewCurveData } from '../canvas/canvasPreviewCurveData'
import type {
  UserNodeOutputCurvePreview,
  UserNodeWellCanvasGuide,
  UserNodeWellCanvasOutputBinding,
  UserNodeWellCanvasTrackBinding,
} from './userNodeWellCanvasTypes'
import { DEFAULT_OUTPUT_CONFIG, isObject, stringFromUnknown } from './userNodeWellCanvasTypes'
import type { UserNodePersistedCurveOutput, UserNodeRunResult } from './types'

export function useUserNodeWellCanvasSync(
  activeCanvas: CanvasDocument | null,
  setError: (error: string | null) => void,
  options: { suspended?: boolean } = {},
) {
  const seenRef = useRef(new Map<string, string>())
  const syncedRef = useRef(new Map<string, string>())
  const timerRef = useRef(new Map<string, number>())

  useEffect(() => {
    const bindings = collectBindings(activeCanvas)
    const activeIds = new Set(bindings.map((binding) => binding.binding.bindingId))

    if (options.suspended) {
      timerRef.current.forEach((timerId) => window.clearTimeout(timerId))
      timerRef.current.clear()
      bindings.forEach(({ binding, params }) => syncWorkflowNodeParamsIfChanged(binding, params, syncedRef.current))
      return
    }

    Array.from(timerRef.current.keys())
      .filter((bindingId) => !activeIds.has(bindingId))
      .forEach((bindingId) => {
        window.clearTimeout(timerRef.current.get(bindingId))
        timerRef.current.delete(bindingId)
        seenRef.current.delete(bindingId)
        syncedRef.current.delete(bindingId)
      })

    bindings.forEach(({ binding, params }) => {
      const serialized = JSON.stringify(params)
      syncWorkflowNodeParamsIfChanged(binding, params, syncedRef.current, serialized)
      const previous = seenRef.current.get(binding.bindingId)
      if (previous == null) {
        seenRef.current.set(binding.bindingId, serialized)
        return
      }
      if (previous === serialized) return
      seenRef.current.set(binding.bindingId, serialized)
      const currentTimer = timerRef.current.get(binding.bindingId)
      if (currentTimer) window.clearTimeout(currentTimer)
      const nextTimer = window.setTimeout(() => {
        timerRef.current.delete(binding.bindingId)
        void rerunBinding(binding, params)
          .then(() => setError(null))
          .catch((error) => {
            const message = error instanceof Error ? error.message : 'Could not update the user node output curve.'
            setError(message)
          })
      }, 250)
      timerRef.current.set(binding.bindingId, nextTimer)
    })

    return () => {
      timerRef.current.forEach((timerId) => window.clearTimeout(timerId))
      timerRef.current.clear()
    }
  }, [activeCanvas, setError, options.suspended])
}

function collectBindings(activeCanvas: CanvasDocument | null) {
  if (!activeCanvas) return []
  const groups = new Map<string, { binding: UserNodeWellCanvasTrackBinding; params: Record<string, unknown> }>()
  activeCanvas.panels.forEach((panel) => panel.tracks.forEach((track) => {
    const binding = readBinding(track.meta)
    if (!binding) return
    const group = groups.get(binding.bindingId) ?? { binding, params: cloneParams(binding.params) }
    track.curves.forEach((curve) => {
      const guide = readGuide(curve.meta)
      const value = curve.fill?.referenceValue
      if (!guide || guide.bindingId !== binding.bindingId || !Number.isFinite(value ?? NaN)) return
      applyGuideParam(group.params, binding, guide, value as number)
    })
    groups.set(binding.bindingId, group)
  }))
  return Array.from(groups.values())
}

function applyGuideParam(
  params: Record<string, unknown>,
  binding: UserNodeWellCanvasTrackBinding,
  guide: UserNodeWellCanvasGuide,
  value: number,
) {
  const patch: Record<string, unknown> = { [guide.paramId]: value }
  if (guide.sourceId) patch[guide.sourceId] = 'manual'
  if (guide.manualId) patch[guide.manualId] = value
  if (binding.mode !== 'scoped' || !binding.scopedRowKey) {
    Object.assign(params, patch)
    return
  }
  const overrides = isObject(params.endpoint_overrides) ? { ...params.endpoint_overrides } : {}
  const currentRow = isObject(overrides[binding.scopedRowKey])
    ? { ...overrides[binding.scopedRowKey] as Record<string, unknown> }
    : {}
  overrides[binding.scopedRowKey] = { ...currentRow, ...patch }
  params.endpoint_overrides = overrides
}

function cloneParams(params: Record<string, unknown>) {
  const next = { ...params }
  if (isObject(params.endpoint_overrides)) {
    next.endpoint_overrides = Object.fromEntries(Object.entries(params.endpoint_overrides).map(([key, value]) => [
      key,
      isObject(value) ? { ...value } : value,
    ]))
  }
  return next
}

function readBinding(meta: Record<string, unknown> | undefined): UserNodeWellCanvasTrackBinding | null {
  const candidate = isObject(meta?.userNodeWellCanvasBinding) ? meta.userNodeWellCanvasBinding : null
  if (!candidate) return null
  return typeof candidate.bindingId === 'string' && typeof candidate.nodeId === 'string'
    ? {
      bindingId: candidate.bindingId,
      mode: candidate.mode === 'scoped' ? 'scoped' : 'direct',
      nodeId: candidate.nodeId,
      params: isObject(candidate.params) ? candidate.params : {},
      inputs: isObject(candidate.inputs) ? candidate.inputs : {},
      scope: candidate.scope ?? null,
      outputConfig: isObject(candidate.outputConfig) ? candidate.outputConfig : { ...DEFAULT_OUTPUT_CONFIG },
      curveName: typeof candidate.curveName === 'string' ? candidate.curveName : null,
      writeEnabled: candidate.writeEnabled !== false,
      workflowId: typeof candidate.workflowId === 'string' ? candidate.workflowId : null,
      workflowNodeId: typeof candidate.workflowNodeId === 'string' ? candidate.workflowNodeId : null,
      scopedRowKey: typeof candidate.scopedRowKey === 'string' ? candidate.scopedRowKey : null,
      outputIndex: typeof candidate.outputIndex === 'number' ? candidate.outputIndex : 0,
      outputCurveId: typeof candidate.outputCurveId === 'string' ? candidate.outputCurveId : '',
      outputWellId: typeof candidate.outputWellId === 'string' ? candidate.outputWellId : '',
      outputDatasetId: typeof candidate.outputDatasetId === 'string' ? candidate.outputDatasetId : '',
    }
    : null
}

function readGuide(meta: Record<string, unknown> | undefined): UserNodeWellCanvasGuide | null {
  const candidate = isObject(meta?.userNodeWellCanvasGuide) ? meta.userNodeWellCanvasGuide : null
  if (!candidate) return null
  return typeof candidate.bindingId === 'string' && typeof candidate.paramId === 'string'
    ? {
      bindingId: candidate.bindingId,
      paramId: candidate.paramId,
      sourceId: typeof candidate.sourceId === 'string' ? candidate.sourceId : null,
      manualId: typeof candidate.manualId === 'string' ? candidate.manualId : null,
    }
    : null
}

function readOutputBinding(meta: Record<string, unknown> | undefined): UserNodeWellCanvasOutputBinding | null {
  const candidate = isObject(meta?.userNodeWellCanvasOutputBinding) ? meta.userNodeWellCanvasOutputBinding : null
  if (!candidate) return null
  return typeof candidate.bindingId === 'string' ? { bindingId: candidate.bindingId } : null
}

async function rerunBinding(
  binding: UserNodeWellCanvasTrackBinding,
  params: Record<string, unknown>,
) {
  syncWorkflowNodeParams(binding, params)
  const result = binding.mode === 'scoped'
    ? await runScopedAndPersistUserNode(binding.nodeId, {
      scope: binding.scope,
      params,
      outputConfig: binding.outputConfig,
      curveName: binding.curveName,
      writeEnabled: binding.writeEnabled,
    })
    : await runAndPersistUserNode(binding.nodeId, {
      inputs: binding.inputs,
      params,
      outputConfig: binding.outputConfig,
      curveName: binding.curveName,
      writeEnabled: binding.writeEnabled,
    })
  refreshProjectBrowserAfterUserNodePersist(result)
  if (result.status === 'done') {
    syncWorkflowNodeResult(binding, result)
    const output = selectBindingOutput(binding, result)
    if (output) {
      publishUserNodeOutputPreview(result, output, binding.outputIndex)
      await syncUserNodeWellCanvasOutputCurve(binding.bindingId, output)
    }
    return
  }
  throw new Error(result.traceback ?? result.validation_errors[0] ?? 'Could not update the user node output curve.')
}

function selectBindingOutput(
  binding: UserNodeWellCanvasTrackBinding,
  result: UserNodeRunResult,
) {
  return result.persisted_outputs.find((output) => output.replaced_curve_id === binding.outputCurveId) ??
    result.persisted_outputs.find((output) => Array.isArray(output.replaced_curve_ids) && output.replaced_curve_ids.includes(binding.outputCurveId)) ??
    result.persisted_outputs.find((output) => output.well_id === binding.outputWellId && output.dataset_id === binding.outputDatasetId) ??
    result.persisted_outputs[binding.outputIndex] ??
    result.persisted_outputs[0]
}

function syncWorkflowNodeParams(
  binding: UserNodeWellCanvasTrackBinding,
  params: Record<string, unknown>,
) {
  if (!binding.workflowId || !binding.workflowNodeId) return
  const store = useWorkflowStore.getState()
  const node = store.getNode(binding.workflowId, binding.workflowNodeId)
  if (!node) return
  if (sameSerialized(node.config.params, params)) return
  store.updateNodeConfig(binding.workflowId, binding.workflowNodeId, { ...node.config, params })
}

function syncWorkflowNodeParamsIfChanged(
  binding: UserNodeWellCanvasTrackBinding,
  params: Record<string, unknown>,
  synced: Map<string, string>,
  serialized = JSON.stringify(params),
) {
  if (synced.get(binding.bindingId) === serialized) return
  syncWorkflowNodeParams(binding, params)
  synced.set(binding.bindingId, serialized)
}

function sameSerialized(left: unknown, right: unknown) {
  return JSON.stringify(left ?? {}) === JSON.stringify(right ?? {})
}

function syncWorkflowNodeResult(
  binding: UserNodeWellCanvasTrackBinding,
  result: UserNodeRunResult,
) {
  if (!binding.workflowId || !binding.workflowNodeId) return
  const store = useWorkflowStore.getState()
  if (!store.getNode(binding.workflowId, binding.workflowNodeId)) return
  const summary = typeof result.outputs === 'object' && result.outputs ? result.outputs.summary : null
  store.applyNodeExecutionResult(binding.workflowId, binding.workflowNodeId, {
    result,
    summary: summary ?? { persisted_outputs: result.persisted_outputs },
  })
}

export async function syncUserNodeWellCanvasOutputCurve(
  bindingId: string,
  output: Pick<UserNodePersistedCurveOutput, 'curve_id' | 'curve_name'>,
) {
  if (!bindingId || typeof output.curve_id !== 'string' || !output.curve_id) return
  const { canvases, retargetCurveProperties } = useCanvasStore.getState()
  const remapped: Array<{ curve_id: string; curve_name?: string; replaced_curve_id: string }> = []
  canvases.forEach((canvas) => canvas.panels.forEach((panel) => panel.tracks.forEach((track) => {
    const binding = readOutputBinding(track.meta)
    if (!binding || binding.bindingId !== bindingId) return
    track.curves.forEach((curve) => {
      remapped.push({
        curve_id: output.curve_id,
        curve_name: typeof output.curve_name === 'string' ? output.curve_name : curve.curveName,
        replaced_curve_id: curve.curveId,
      })
      retargetCurveProperties(canvas.canvasId, panel.panelId, track.trackId, curve.instanceId, {
        curveId: output.curve_id,
        curveName: typeof output.curve_name === 'string' ? output.curve_name : curve.curveName,
      })
    })
  })))
  dispatchCurveReload(remapped)
}

export function dispatchCurveReload(replacedCurves: Array<{ curve_id: string; curve_name?: string; replaced_curve_id: string }>) {
  if (replacedCurves.length === 0 || typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
  window.dispatchEvent(new CustomEvent('clastos:curve-remapped', { detail: { replacedCurves } }))
}

export function publishUserNodeOutputPreview(
  result: UserNodeRunResult,
  output: UserNodePersistedCurveOutput,
  outputIndex = 0,
) {
  const curve = outputCurveAt(result, outputIndex)
  if (!curve) return
  publishCanvasPreviewCurveData({
    curveId: output.curve_id,
    curveName: output.curve_name || stringFromUnknown(curve.name) || output.curve_id,
    unit: output.unit ?? stringFromUnknown(curve.unit) ?? '',
    depth: curve.depth,
    value: curve.values,
    depthFrom: Math.min(...curve.depth),
    depthTo: Math.max(...curve.depth),
  })
}

function outputCurveAt(result: UserNodeRunResult, outputIndex: number): UserNodeOutputCurvePreview | null {
  const curves = isObject(result.outputs) && Array.isArray(result.outputs.curves) ? result.outputs.curves : []
  const preferred = normalizeOutputCurve(curves[outputIndex])
  if (preferred) return preferred
  return firstOutputCurve(result)
}

function firstOutputCurve(result: UserNodeRunResult): UserNodeOutputCurvePreview | null {
  const curves = isObject(result.outputs) && Array.isArray(result.outputs.curves) ? result.outputs.curves : []
  return normalizeOutputCurve(curves.find((item) => isObject(item) && Array.isArray(item.depth) && Array.isArray(item.values)))
}

function normalizeOutputCurve(curve: unknown): UserNodeOutputCurvePreview | null {
  if (!isObject(curve) || !Array.isArray(curve.depth) || !Array.isArray(curve.values)) return null
  const depthInput = curve.depth
  const valueInput = curve.values
  const pairs = depthInput.slice(0, Math.min(depthInput.length, valueInput.length)).flatMap((depthValue: unknown, index: number) =>
    typeof depthValue === 'number' && Number.isFinite(depthValue)
      ? [{ depth: depthValue, value: valueInput[index] }]
      : [],
  )
  const depth = pairs.map((item: { depth: number; value: unknown }) => item.depth)
  const values = pairs.map((item: { depth: number; value: unknown }) => typeof item.value === 'number' && Number.isFinite(item.value) ? item.value : null)
  return depth.length > 0
    ? { name: stringFromUnknown(curve.name), unit: stringFromUnknown(curve.unit), depth, values }
    : null
}
