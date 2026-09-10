import { useEffect, useRef } from 'react'
import type { CanvasDocument, CurveOnTrack } from '../canvas-engine/models'
import { fetchBackendJson } from '../../lib/backendClient'
import { getActiveWorkspaceTab } from '../../components/activeWorkspaceTab'
import { useAppStore } from '../../shared/stores/appStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { useCanvasStore } from '../../stores/canvasStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { updateCanvasDocument, withUpdatedTimestamp } from '../../stores/slices/canvasHelpers'
import { publishCanvasPreviewCurveData } from '../canvas/canvasPreviewCurveData'
import { useWorkflowStore } from '../workflow/store'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'
import { runAndPersistUserNode, runScopedAndPersistUserNode } from './api'
import type { UserNodePersistedCurveOutput, UserNodeRecord, UserNodeRunResult } from './types'

type LaunchMode = 'direct' | 'scoped'
type GuideSource = 'p5' | 'p95' | 'min_value' | 'max_value' | 'mean' | 'median' | 'default_10' | 'default_150' | 'global_p5' | 'global_p95' | 'manual'

interface CurveDisplayDefaults {
  color_hex: string
  scale_min: number | null
  scale_max: number | null
  scale_type: 'linear' | 'log'
  scale_reversed: boolean
  display_name?: string | null
}

interface CurveMetadata {
  curve_id: string
  curve_name: string
  unit: string
  depth_from: number
  depth_to: number
  display_defaults?: CurveDisplayDefaults
}

interface GuideStats {
  p5: number
  p95: number
  min_value: number
  max_value: number
  mean: number
  median: number
}

interface GuideCurveData {
  curve_id?: string
  curve_name?: string
  unit?: string
  depth_from?: number
  depth_to?: number
  depth?: number[]
  value?: Array<number | null>
  min_value?: number | null
  max_value?: number | null
}

interface UserNodeOutputCurvePreview {
  name: string | null
  unit: string | null
  depth: number[]
  values: Array<number | null>
}

interface EndpointGuidePlan {
  label: string
  paramId: string
  endpoint: 'min' | 'max' | 'value'
  value: number | null
  source: GuideSource
  sourceId: string
  manualId: string
  manualValue: number | null
  fallbackValue: number | null
  scopedRowKey?: string | null
}

interface ScopedGuideRow {
  key: string
  wellId: string
  datasetId: string
  curveId: string
  topMd: number | null
  baseMd: number | null
}

interface UserNodeWellCanvasTrackBinding {
  bindingId: string
  mode: LaunchMode
  nodeId: string
  params: Record<string, unknown>
  inputs: Record<string, unknown>
  scope: unknown
  outputConfig: Record<string, unknown>
  curveName: string | null
  writeEnabled: boolean
  workflowId: string | null
  workflowNodeId: string | null
  scopedRowKey: string | null
  outputIndex: number
  outputCurveId: string
  outputWellId: string
  outputDatasetId: string
}

interface UserNodeWellCanvasGuide {
  bindingId: string
  paramId: string
  sourceId: string | null
  manualId: string | null
}

interface UserNodeWellCanvasOutputBinding {
  bindingId: string
}

interface BuiltTrack {
  trackId: string
  width: number
  curves: CurveOnTrack[]
  grid: {
    vertical: 'major'
    horizontal: true
  }
  headerTemplate: 'classic'
  trackType: 'curve'
  label: string
  meta?: Record<string, unknown>
}

interface UserNodeWellCanvasPlan {
  wellId: string
  wellName: string
  datasetId: string | null
  output: UserNodePersistedCurveOutput | null
  inputCurveId: string | null
  guides: EndpointGuidePlan[]
  inputPlans: UserNodeWellCanvasInputPlan[]
  binding: UserNodeWellCanvasTrackBinding | null
}

interface UserNodeWellCanvasInputPlan {
  input: UserNodeWellCanvasLaunchRequest['node']['inputs'][number]
  inputCurveId: string
  guides: EndpointGuidePlan[]
}

interface ScopePlanRow {
  wellId: string
  wellName: string | null
  datasetId: string | null
  curveId: string | null
}

interface UserNodeWellCanvasOutputRef {
  well_id: string
  dataset_id: string
  source_curve_id?: string | null
}

export interface UserNodeWellCanvasLaunchRequest {
  mode: LaunchMode
  node: Pick<UserNodeRecord, 'id' | 'name' | 'inputs' | 'params'>
  result: UserNodeRunResult
  params: Record<string, unknown>
  inputs?: Record<string, unknown>
  scope?: unknown
  outputConfig?: Record<string, unknown>
  curveName?: string | null
  writeEnabled?: boolean
  workflowId?: string | null
  workflowNodeId?: string | null
  reuseCanvasId?: string | null
}

const DEFAULT_OUTPUT_CONFIG = { target: 'parent', suffix: '', onConflict: 'overwrite' }
const CURVE_DATA_READY_RETRIES = 6
const CURVE_DATA_READY_DELAY_MS = 150
const GUIDE_SOURCES = new Set<GuideSource>(['p5', 'p95', 'min_value', 'max_value', 'mean', 'median', 'default_10', 'default_150', 'global_p5', 'global_p95', 'manual'])

export function createUserNodeWellCanvasPlan(
  request: UserNodeWellCanvasLaunchRequest,
): UserNodeWellCanvasPlan | null {
  return createUserNodeWellCanvasPlans(request)[0] ?? null
}

function createUserNodeWellCanvasPlans(
  request: UserNodeWellCanvasLaunchRequest,
): UserNodeWellCanvasPlan[] {
  const outputPlans = request.result.persisted_outputs
    .map((output, outputIndex) => createUserNodeWellCanvasPlanForOutput(request, output, outputIndex))
    .filter((plan): plan is UserNodeWellCanvasPlan => plan != null)
  const coveredWells = new Set(outputPlans.map((plan) => plan.wellId))
  const missingScopePlans = scopePlanRows(request.scope)
    .filter((row) => !coveredWells.has(row.wellId))
    .map((row, index) => createUserNodeWellCanvasPlanForScopeRow(request, row, outputPlans.length + index))
    .filter((plan): plan is UserNodeWellCanvasPlan => plan != null)
  return [...outputPlans, ...missingScopePlans]
}

function createUserNodeWellCanvasPlanForOutput(
  request: UserNodeWellCanvasLaunchRequest,
  output: UserNodePersistedCurveOutput,
  outputIndex: number,
): UserNodeWellCanvasPlan | null {
  if (!output?.curve_id || !output.well_id) return null
  const wellName = useProjectStore.getState().wells.find((well) => well.well_id === output.well_id)?.well_name ?? output.well_id
  const inputPlans = resolveInputPlans(request, output)
  const inputCurveId = inputPlans[0]?.inputCurveId ?? null
  const guides = inputPlans[0]?.guides ?? []
  const binding = inputPlans.some((inputPlan) => inputPlan.guides.length > 0)
    ? {
      bindingId: crypto.randomUUID(),
      mode: request.mode,
      nodeId: request.node.id,
      params: { ...request.params },
      inputs: { ...(request.inputs ?? {}) },
      scope: request.scope ?? null,
      outputConfig: { ...(request.outputConfig ?? DEFAULT_OUTPUT_CONFIG) },
      curveName: request.curveName ?? output.curve_name ?? null,
      writeEnabled: request.writeEnabled ?? true,
      workflowId: request.workflowId ?? null,
      workflowNodeId: request.workflowNodeId ?? null,
      scopedRowKey: null,
      outputIndex,
      outputCurveId: output.curve_id,
      outputWellId: output.well_id,
      outputDatasetId: output.dataset_id,
    }
    : null
  return { wellId: output.well_id, wellName, datasetId: output.dataset_id, output, inputCurveId, guides, inputPlans, binding }
}

function createUserNodeWellCanvasPlanForScopeRow(
  request: UserNodeWellCanvasLaunchRequest,
  row: ScopePlanRow,
  outputIndex: number,
): UserNodeWellCanvasPlan | null {
  const outputRef = { well_id: row.wellId, dataset_id: row.datasetId ?? '', source_curve_id: row.curveId }
  const inputPlans = resolveInputPlans(request, outputRef)
  if (inputPlans.length === 0) return null
  const inputCurveId = inputPlans[0]?.inputCurveId ?? null
  const guides = inputPlans[0]?.guides ?? []
  const binding = inputPlans.some((inputPlan) => inputPlan.guides.length > 0)
    ? {
      bindingId: crypto.randomUUID(),
      mode: request.mode,
      nodeId: request.node.id,
      params: { ...request.params },
      inputs: { ...(request.inputs ?? {}) },
      scope: request.scope ?? null,
      outputConfig: { ...(request.outputConfig ?? DEFAULT_OUTPUT_CONFIG) },
      curveName: request.curveName ?? null,
      writeEnabled: request.writeEnabled ?? true,
      workflowId: request.workflowId ?? null,
      workflowNodeId: request.workflowNodeId ?? null,
      scopedRowKey: null,
      outputIndex,
      outputCurveId: '',
      outputWellId: row.wellId,
      outputDatasetId: row.datasetId ?? '',
    }
    : null
  return { wellId: row.wellId, wellName: row.wellName ?? row.wellId, datasetId: row.datasetId, output: null, inputCurveId, guides, inputPlans, binding }
}

export async function launchUserNodeWellCanvas(
  request: UserNodeWellCanvasLaunchRequest,
): Promise<string> {
  const plans = createUserNodeWellCanvasPlans(request)
  if (plans.length === 0) throw new Error('Run and save a well-linked curve output before launching a Well Canvas.')
  const catalogs = await fetchCurveCatalogs(plans.map((plan) => plan.wellId))
  const built = await Promise.all(plans.map(async (plan) => {
    const curves = catalogs.get(plan.wellId) ?? []
    const inputTracks = await Promise.all(plan.inputPlans.map(async (inputPlan) => ({
      inputPlan,
      inputMeta: curves.find((curve) => curve.curve_id === inputPlan.inputCurveId) ?? null,
      guides: await materializeGuidePlans(request, plan, inputPlan),
    })))
    const firstInputMeta = inputTracks.find((track) => track.inputMeta)?.inputMeta ?? null
    const outputMeta = plan.output ? curves.find((curve) => curve.curve_id === plan.output?.curve_id) ?? outputMetadataFromPersistedCurve(plan.output, firstInputMeta) : null
    const depthFrom = Math.min(...[outputMeta?.depth_from, ...inputTracks.map((track) => track.inputMeta?.depth_from)].filter((value): value is number => Number.isFinite(value ?? NaN)))
    const depthTo = Math.max(...[outputMeta?.depth_to, ...inputTracks.map((track) => track.inputMeta?.depth_to)].filter((value): value is number => Number.isFinite(value ?? NaN)))
    return { plan, inputTracks, outputMeta, depthFrom, depthTo, tracks: buildWellCanvasTracks(plan, outputMeta, inputTracks, null) }
  }))
  const first = built[0]
  const multiWellCount = Math.max(uniqueWellIdsFromScope(request.scope).length, new Set(plans.map((plan) => plan.wellId)).size)
  const store = useCanvasStore.getState()
  const canvasName = multiWellCount > 1 ? `${request.node.name} • Multiwell (${multiWellCount} wells)` : `${request.node.name} • ${first.plan.wellName}`
  const existingCanvas = request.reuseCanvasId
    ? store.canvases.find((canvas) => canvas.canvasId === request.reuseCanvasId)
    : null
  const canvasId = existingCanvas?.canvasId ?? store.createCanvas(canvasName)
  if (existingCanvas) store.renameCanvas(canvasId, canvasName)
  store.setActiveWell(first.plan.wellId, first.plan.wellName)
  store.setActiveCanvas(canvasId)
  const panelId = useCanvasStore.getState().canvases.find((canvas) => canvas.canvasId === canvasId)?.panels[0]?.panelId
  if (!panelId) throw new Error('Could not initialize the Well Canvas panel.')

  const depthFrom = Math.min(...built.map((item) => item.depthFrom).filter((value) => Number.isFinite(value)))
  const depthTo = Math.max(...built.map((item) => item.depthTo).filter((value) => Number.isFinite(value)))
  const viewport = Number.isFinite(depthFrom) && Number.isFinite(depthTo) && depthFrom < depthTo
    ? { depthFrom, depthTo }
    : { depthFrom: first.outputMeta?.depth_from ?? first.depthFrom, depthTo: first.outputMeta?.depth_to ?? first.depthTo }
  const tracks = built.flatMap((item) => item.tracks)
  built.forEach((item, index) => {
    if (item.plan.output) publishUserNodeOutputPreview(request.result, item.plan.output, index)
  })
  useCanvasStore.setState((state) => ({
    canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
      ...canvas,
      masterViewport: viewport,
      panels: canvas.panels.map((panel) => panel.panelId === panelId
        ? { ...panel, viewport, tracks }
        : (panel.linkedToMaster ? { ...panel, viewport } : panel)),
    })),
    selectedTrackId: tracks[0]?.trackId ?? null,
    selectedCurveInstanceId: tracks[0]?.curves[0]?.instanceId ?? null,
    selectedCurveInstanceIds: tracks[0]?.curves[0]?.instanceId ? [tracks[0].curves[0].instanceId] : [],
  }))

  upsertWellCanvasWorkspaceTab(canvasName, canvasId)
  useAppStore.getState().setCurrentView('wellCanvas')
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event('clastos:well-loaded'))
    dispatchCurveReload(plans.flatMap((plan) => plan.output ? [{ curve_id: plan.output.curve_id, curve_name: plan.output.curve_name, replaced_curve_id: plan.output.curve_id }] : []))
  }
  void store.saveCanvasesToDB().catch((error) => {
    console.warn('Failed to persist launched user-node Well Canvas', error)
  })
  return canvasId
}

function outputMetadataFromPersistedCurve(
  output: UserNodePersistedCurveOutput,
  inputMeta: CurveMetadata | null,
): CurveMetadata {
  return {
    curve_id: output.curve_id,
    curve_name: output.curve_name || 'Output',
    unit: output.unit ?? '',
    depth_from: inputMeta?.depth_from ?? 0,
    depth_to: inputMeta?.depth_to ?? 1,
  }
}

async function fetchCurveCatalogs(wellIds: string[]) {
  const uniqueWellIds = Array.from(new Set(wellIds.filter(Boolean)))
  const entries = await Promise.all(uniqueWellIds.map(async (wellId) => [
    wellId,
    await fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${wellId}`),
  ] as const))
  return new Map(entries)
}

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

function resolveInputCurveId(
  request: UserNodeWellCanvasLaunchRequest,
  output: UserNodeWellCanvasOutputRef,
): string | null {
  if (typeof output.source_curve_id === 'string' && output.source_curve_id) return output.source_curve_id
  const directCurves = Object.values(request.inputs ?? {})
    .map(readCurveId)
    .filter((value): value is string => Boolean(value))
  if (directCurves.length === 1) return directCurves[0]
  return inferScopedInputCurveId(request, output)
}

function resolveInputPlans(
  request: UserNodeWellCanvasLaunchRequest,
  output: UserNodeWellCanvasOutputRef,
): UserNodeWellCanvasInputPlan[] {
  const curveInputs = request.node.inputs.filter((input) => input.type === 'Curve')
  const inputPlans = curveInputs.flatMap<UserNodeWellCanvasInputPlan>((input) => {
    const inputCurveId = resolveInputCurveIdForInput(request, output, input)
    if (!inputCurveId) return []
    const guides = resolveGuidePlansForInput(request, input, inputCurveId)
    return [{ input, inputCurveId, guides }]
  })
  if (inputPlans.length > 0) return inputPlans

  const fallbackCurveId = resolveInputCurveId(request, output)
  if (!fallbackCurveId) return []
  const fallbackInput = curveInputs[0]
  return [{
    input: fallbackInput ?? {
      id: 'curve',
      label: 'Input',
      type: 'Curve',
      required: true,
      multiple: false,
      requirements: { dataset_types: [], measurements: [], curve_names: [] },
    },
    inputCurveId: fallbackCurveId,
    guides: fallbackInput ? resolveGuidePlansForInput(request, fallbackInput, fallbackCurveId) : [],
  }]
}

function resolveInputCurveIdForInput(
  request: UserNodeWellCanvasLaunchRequest,
  output: UserNodeWellCanvasOutputRef,
  input: UserNodeWellCanvasLaunchRequest['node']['inputs'][number],
): string | null {
  const direct = readCurveId((request.inputs ?? {})[input.id])
  if (direct) return direct
  if (typeof output.source_curve_id === 'string' && output.source_curve_id) {
    const rows = matchScopedRows(readScopedRows(request.scope), input)
    if (rows.some((row) => row.curve_id === output.source_curve_id)) return output.source_curve_id
    if (request.node.inputs.filter((item) => item.type === 'Curve').length === 1) return output.source_curve_id
  }
  return inferScopedInputCurveIdForInput(request, output, input)
}

function resolveGuidePlansForInput(
  request: UserNodeWellCanvasLaunchRequest,
  input: UserNodeWellCanvasLaunchRequest['node']['inputs'][number],
  inputCurveId: string | null,
): EndpointGuidePlan[] {
  if (!inputCurveId) return []
  const targetScope = `input:${input.id}`
  return request.node.params
    .map((param) => {
      const endpoint = resolveGuideEndpoint(param, targetScope)
      if (param.type !== 'number' || !endpoint) return null
      const sourceId = `${param.id}_source`
      const manualId = `${param.id}_manual`
      const source = inferGuideSource(param.id, endpoint, param.default, request.params)
      const manualValue = numberFromUnknown(request.params[manualId]) ?? numberFromUnknown(request.params[param.id])
      const value = resolveGuideValue(source, param.id, param.default, request.params)
      return {
        label: param.label,
        paramId: param.id,
        endpoint,
        value,
        source,
        sourceId,
        manualId,
        manualValue,
        fallbackValue: numberFromUnknown(param.default),
      }
    })
    .filter((guide): guide is EndpointGuidePlan => guide != null)
}

function resolveGuideEndpoint(
  param: Pick<UserNodeRecord['params'][number], 'scope' | 'endpoint' | 'type'>,
  targetScope: string,
) {
  if (param.type !== 'number') return null
  if (param.scope !== targetScope) return null
  return param.endpoint === 'min' || param.endpoint === 'max' ? param.endpoint : 'value'
}

function resolveGuideValue(
  source: GuideSource,
  paramId: string,
  fallback: unknown,
  params: Record<string, unknown>,
) {
  const direct = numberFromUnknown(params[paramId])
  const manual = numberFromUnknown(params[`${paramId}_manual`])
  const derived = sourceGuideValue(source, null, null, manual ?? direct)
  if (derived != null) return derived
  if (direct != null) return direct
  if (manual != null) return manual
  return numberFromUnknown(fallback)
}

async function materializeGuidePlans(
  request: UserNodeWellCanvasLaunchRequest,
  plan: UserNodeWellCanvasPlan,
  inputPlan: UserNodeWellCanvasInputPlan,
): Promise<Array<EndpointGuidePlan & { value: number }>> {
  const scopedGuides = await materializeScopedGuidePlans(request, plan, inputPlan)
  if (scopedGuides.length > 0) return scopedGuides
  const { guides, inputCurveId } = inputPlan
  if (!inputCurveId || guides.every((guide) => Number.isFinite(guide.value ?? NaN))) {
    return guides
      .filter((guide): guide is EndpointGuidePlan & { value: number } => Number.isFinite(guide.value ?? NaN))
      .map((guide) => ({ ...guide, value: guide.value as number }))
  }
  const curve = await fetchCurveDataWithRetry(inputCurveId)
  const stats = computeGuideStats(Array.isArray(curve.value) ? curve.value : [])
  return guides
    .map((guide) => {
      if (Number.isFinite(guide.value ?? NaN)) return { ...guide, value: guide.value as number }
      const derived = sourceGuideValue(guide.source, stats, stats, guide.manualValue)
      const value = derived ?? guide.fallbackValue
      return Number.isFinite(value ?? NaN) ? { ...guide, value: value as number } : null
    })
    .filter((guide): guide is EndpointGuidePlan & { value: number } => guide != null)
}

async function materializeScopedGuidePlans(
  request: UserNodeWellCanvasLaunchRequest,
  plan: UserNodeWellCanvasPlan,
  inputPlan: UserNodeWellCanvasInputPlan,
): Promise<Array<EndpointGuidePlan & { value: number }>> {
  if (request.mode !== 'scoped' || !inputPlan.inputCurveId || inputPlan.guides.length === 0) return []
  const rows = expandScopedGuideRows(matchScopedRows(readScopedRows(request.scope), inputPlan.input))
  if (rows.length === 0) return []
  const selectedRow = selectScopedGuideRow(rows, plan, inputPlan.inputCurveId)
  if (!selectedRow) return []
  const { byRow, globalStats } = await computeScopedGuideRowStats(rows)
  const rowStats = byRow[selectedRow.key] ?? null
  const rowOverride = readRowOverride(request.params, selectedRow.key)
  return inputPlan.guides
    .map<EndpointGuidePlan & { value: number } | null>((guide) => {
      const source = readGuideSource(rowOverride?.[guide.sourceId]) ?? guide.source
      const manualValue = numberFromUnknown(rowOverride?.[guide.manualId]) ?? guide.manualValue
      const value = sourceGuideValue(source, rowStats, globalStats, manualValue) ?? guide.value ?? guide.fallbackValue
      return Number.isFinite(value ?? NaN) ? { ...guide, source, manualValue, value: value as number, scopedRowKey: selectedRow.key } : null
    })
    .filter((guide): guide is EndpointGuidePlan & { value: number } => guide != null)
}

function readGuideSource(value: unknown): GuideSource | null {
  return typeof value === 'string' && GUIDE_SOURCES.has(value as GuideSource) ? value as GuideSource : null
}

function computeGuideStats(values: Array<number | null> | number[]) {
  const sorted = values
    .map((value) => typeof value === 'number' && Number.isFinite(value) ? value : null)
    .filter((value): value is number => value != null)
    .sort((left, right) => left - right)
  if (sorted.length === 0) return null
  const mid = Math.floor(sorted.length / 2)
  const at = (ratio: number) => sorted[Math.max(0, Math.min(sorted.length - 1, Math.round((sorted.length - 1) * ratio)))]
  return {
    p5: at(0.05),
    p95: at(0.95),
    min_value: sorted[0],
    max_value: sorted[sorted.length - 1],
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    median: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
  } satisfies GuideStats
}

function sourceGuideValue(
  source: GuideSource,
  stats: GuideStats | null,
  globalStats: GuideStats | null,
  manual: number | null,
) {
  if (source === 'manual') return manual
  if (source === 'default_10') return 10
  if (source === 'default_150') return 150
  if (source === 'global_p5') return globalStats?.p5 ?? null
  if (source === 'global_p95') return globalStats?.p95 ?? null
  return stats?.[source as keyof GuideStats] ?? null
}

function numberFromUnknown(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

async function fetchCurveDataWithRetry(curveId: string) {
  let lastError: unknown = null
  for (let attempt = 0; attempt < CURVE_DATA_READY_RETRIES; attempt += 1) {
    try {
      return await fetchBackendJson<GuideCurveData>(`/curve-data/${curveId}?max_points=20000`)
    } catch (error) {
      lastError = error
      if (attempt === CURVE_DATA_READY_RETRIES - 1) break
      await new Promise((resolve) => window.setTimeout(resolve, CURVE_DATA_READY_DELAY_MS))
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Saved output curve is not ready yet.')
}

function buildCurveTrackCurve(
  curve: CurveMetadata,
  wellId: string,
  wellName: string,
  curveData?: GuideCurveData | null,
): Omit<CurveOnTrack, 'instanceId'> {
  const defaults = curve.display_defaults
  const scale = resolveCurveScale(curve, curveData)
  return {
    curveId: curve.curve_id,
    curveName: curve.curve_name,
    wellId,
    wellName,
    color: defaults?.color_hex ?? '#94A3B8',
    lineWidth: 2,
    opacity: 1,
    scaleMin: scale.min,
    scaleMax: scale.max,
    scaleType: defaults?.scale_type ?? 'linear',
    scaleReversed: defaults?.scale_reversed ?? false,
    visible: true,
    displayName: defaults?.display_name ?? curve.curve_name,
    unit: curveData?.unit ?? curve.unit,
  }
}

function buildCurveInstance(curve: Omit<CurveOnTrack, 'instanceId'>): CurveOnTrack {
  return { ...curve, instanceId: crypto.randomUUID() }
}

function bindLaunchedCanvasToActiveWellCanvasTab(canvasId: string) {
  const workspace = useWorkspaceStore.getState()
  const layout = workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout
  const activeTab = getActiveWorkspaceTab(layout)
  if (!activeTab || activeTab.component !== 'well_canvas') return
  const plotInstances = usePlotInstanceStore.getState()
  plotInstances.initInstance(activeTab.documentId, 'well_canvas', { canvasId })
  plotInstances.updateInstance(activeTab.documentId, { canvasId, config: { canvasId } })
}

function upsertWellCanvasWorkspaceTab(canvasName: string, canvasId: string) {
  const documentId = findWellCanvasDocumentId(canvasId)
  const workspace = useWorkspaceStore.getState()
  const plotInstances = usePlotInstanceStore.getState()
  if (documentId && workspace.updatePlotInWorkspace(documentId, { name: canvasName, config: { canvasId } })) {
    plotInstances.initInstance(documentId, 'well_canvas', { canvasId })
    plotInstances.updateInstance(documentId, { canvasId, config: { canvasId } })
    return
  }
  const nextDocumentId = workspace.openPlotInWorkspace('well_canvas', {
    name: canvasName,
    config: { canvasId },
  })
  if (nextDocumentId) {
    plotInstances.initInstance(nextDocumentId, 'well_canvas', { canvasId })
    plotInstances.updateInstance(nextDocumentId, { canvasId, config: { canvasId } })
    return
  }
  bindLaunchedCanvasToActiveWellCanvasTab(canvasId)
}

function findWellCanvasDocumentId(canvasId: string) {
  const instance = Object.values(usePlotInstanceStore.getState().instances)
    .find((item) => item.type === 'well_canvas' && item.canvasId === canvasId)
  if (instance) return instance.documentId
  const workspace = useWorkspaceStore.getState()
  const layout = workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout
  return findWellCanvasTabInLayout(layout?.layout, canvasId)
}

function findWellCanvasTabInLayout(node: unknown, canvasId: string): string | null {
  if (!isObject(node)) return null
  if (node.type === 'tab' && node.component === 'well_canvas' && isObject(node.config) && node.config.canvasId === canvasId && typeof node.id === 'string') return node.id
  const children = Array.isArray(node.children) ? node.children : []
  for (const child of children) {
    const match = findWellCanvasTabInLayout(child, canvasId)
    if (match) return match
  }
  return null
}

function buildWellCanvasTracks(
  plan: UserNodeWellCanvasPlan,
  outputMeta: CurveMetadata | null,
  inputTracks: Array<{
    inputPlan: UserNodeWellCanvasInputPlan
    inputMeta: CurveMetadata | null
    guides: Array<EndpointGuidePlan & { value: number }>
  }>,
  outputData: GuideCurveData | null,
): BuiltTrack[] {
  const tracks: BuiltTrack[] = []
  const binding = scopedBinding(plan.binding, inputTracks.flatMap((track) => track.guides))
  inputTracks.forEach(({ inputMeta, guides }) => {
    if (!inputMeta) return
    const inputTrackId = crypto.randomUUID()
    tracks.push({
      trackId: inputTrackId,
      width: 180,
      curves: [
        buildCurveInstance(buildCurveTrackCurve(inputMeta, plan.wellId, plan.wellName, null)),
        ...guides.map((guide, index) => buildCurveInstance(buildGuideCurve(inputMeta, outputMeta, plan, guide, index))),
      ],
      grid: { vertical: 'major', horizontal: true },
      headerTemplate: 'classic',
      trackType: 'curve',
      label: inputMeta.display_defaults?.display_name ?? inputMeta.curve_name,
      meta: binding ? { userNodeWellCanvasBinding: binding } : undefined,
    })
  })
  if (outputMeta) {
    tracks.push({
      trackId: crypto.randomUUID(),
      width: 180,
      curves: [buildCurveInstance(buildCurveTrackCurve(outputMeta, plan.wellId, plan.wellName, outputData))],
      grid: { vertical: 'major', horizontal: true },
      headerTemplate: 'classic',
      trackType: 'curve',
      label: outputMeta.display_defaults?.display_name ?? outputMeta.curve_name,
      meta: binding ? { userNodeWellCanvasOutputBinding: { bindingId: binding.bindingId } satisfies UserNodeWellCanvasOutputBinding } : undefined,
    })
  }
  return tracks
}

function scopedBinding(
  binding: UserNodeWellCanvasTrackBinding | null,
  guides: Array<EndpointGuidePlan & { value: number }>,
) {
  if (!binding) return null
  const scopedRowKey = guides.find((guide) => typeof guide.scopedRowKey === 'string')?.scopedRowKey ?? null
  return scopedRowKey ? { ...binding, scopedRowKey } : binding
}

function resolveCurveScale(
  curve: Pick<CurveMetadata, 'display_defaults'> | null | undefined,
  curveData?: GuideCurveData | null,
) {
  const defaultMin = curve?.display_defaults?.scale_min
  const defaultMax = curve?.display_defaults?.scale_max
  if (Number.isFinite(defaultMin ?? NaN) && Number.isFinite(defaultMax ?? NaN) && defaultMin !== defaultMax) {
    return { min: defaultMin as number, max: defaultMax as number }
  }
  const values = Array.isArray(curveData?.value)
    ? curveData.value.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
    : []
  const dataMin = numberFromUnknown(curveData?.min_value) ?? (values.length > 0 ? Math.min(...values) : null)
  const dataMax = numberFromUnknown(curveData?.max_value) ?? (values.length > 0 ? Math.max(...values) : null)
  if (dataMin != null && dataMax != null) {
    if (dataMin === dataMax) {
      const pad = dataMin === 0 ? 1 : Math.abs(dataMin) * 0.05
      return { min: dataMin - pad, max: dataMax + pad }
    }
    return { min: dataMin, max: dataMax }
  }
  return { min: 0, max: 1 }
}

function buildGuideCurve(
  input: CurveMetadata,
  output: CurveMetadata | null,
  plan: UserNodeWellCanvasPlan,
  guide: EndpointGuidePlan & { value: number },
  index: number,
): Omit<CurveOnTrack, 'instanceId'> {
  const source = buildCurveTrackCurve(input, plan.wellId, plan.wellName)
  const color = index % 2 === 0 ? source.color : output?.display_defaults?.color_hex ?? '#F97316'
  return {
    ...source,
    color: typeof color === 'string' ? color : source.color,
    opacity: 0,
    lineWidth: 1,
    displayName: guide.label,
    fill: {
      mode: 'reference',
      referenceValue: guide.value,
      color: typeof color === 'string' ? color : source.color,
      positiveColor: typeof color === 'string' ? color : source.color,
      negativeColor: typeof color === 'string' ? color : source.color,
      opacity: 0,
      displayName: guide.label,
    },
    meta: plan.binding
      ? { userNodeWellCanvasGuide: { bindingId: plan.binding.bindingId, paramId: guide.paramId, sourceId: guide.sourceId, manualId: guide.manualId } satisfies UserNodeWellCanvasGuide }
      : undefined,
  }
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

function dispatchCurveReload(replacedCurves: Array<{ curve_id: string; curve_name?: string; replaced_curve_id: string }>) {
  if (replacedCurves.length === 0 || typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
  window.dispatchEvent(new CustomEvent('clastos:curve-remapped', { detail: { replacedCurves } }))
}

function publishUserNodeOutputPreview(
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

function stringFromUnknown(value: unknown) {
  return typeof value === 'string' ? value : null
}

function readCurveId(value: unknown): string | null {
  return isObject(value) && typeof value.curve_id === 'string' ? value.curve_id : null
}

function inferScopedInputCurveId(
  request: UserNodeWellCanvasLaunchRequest,
  output: UserNodeWellCanvasOutputRef,
): string | null {
  const scopedRows = readScopedRows(request.scope)
  const scopedCurves = scopedRows
    .map((row) => row.curve_id)
    .filter((value): value is string => Boolean(value))
  if (scopedCurves.length === 1) return scopedCurves[0]

  const curveInputs = request.node.inputs.filter((input) => input.type === 'Curve')
  if (curveInputs.length !== 1) return null
  const [curveInput] = curveInputs
  const sameWell = scopedRows.filter((row) => row.well_id === output.well_id)
  const sameDataset = sameWell.filter((row) => row.dataset_id === output.dataset_id)
  return selectUniqueCurveId(matchScopedRows(sameDataset, curveInput)) ??
    selectUniqueCurveId(matchScopedRows(sameWell, curveInput)) ??
    selectUniqueCurveId(sameDataset) ??
    selectUniqueCurveId(sameWell)
}

function inferScopedInputCurveIdForInput(
  request: UserNodeWellCanvasLaunchRequest,
  output: UserNodeWellCanvasOutputRef,
  input: UserNodeWellCanvasLaunchRequest['node']['inputs'][number],
): string | null {
  const scopedRows = readScopedRows(request.scope)
  const sameWell = scopedRows.filter((row) => row.well_id === output.well_id)
  const sameDataset = sameWell.filter((row) => row.dataset_id === output.dataset_id)
  return selectUniqueCurveId(matchScopedRows(sameDataset, input)) ??
    selectUniqueCurveId(matchScopedRows(sameWell, input))
}

function readScopedRows(scope: unknown) {
  if (!isObject(scope) || !Array.isArray(scope.resolved)) return []
  return scope.resolved.filter((item): item is Record<string, unknown> => isObject(item))
}

function uniqueWellIdsFromScope(scope: unknown) {
  return Array.from(new Set(readScopedRows(scope)
    .map((row) => (typeof row.well_id === 'string' ? row.well_id : null))
    .filter((value): value is string => Boolean(value))))
}

function scopePlanRows(scope: unknown): ScopePlanRow[] {
  const rows = readScopedRows(scope)
  const byWell = new Map<string, ScopePlanRow>()
  rows.forEach((row) => {
    const wellId = typeof row.well_id === 'string' ? row.well_id : null
    if (!wellId || byWell.has(wellId)) return
    byWell.set(wellId, {
      wellId,
      wellName: typeof row.well_name === 'string' ? row.well_name : null,
      datasetId: typeof row.dataset_id === 'string' ? row.dataset_id : null,
      curveId: typeof row.curve_id === 'string' ? row.curve_id : null,
    })
  })
  return Array.from(byWell.values())
}

function expandScopedGuideRows(rows: Record<string, unknown>[]) {
  return rows.flatMap<ScopedGuideRow>((row) => {
    const wellId = typeof row.well_id === 'string' ? row.well_id : null
    const datasetId = typeof row.dataset_id === 'string' ? row.dataset_id : null
    const curveId = typeof row.curve_id === 'string' ? row.curve_id : null
    if (!wellId || !datasetId || !curveId) return []
    const zones = Array.isArray(row.zones) ? row.zones.filter((zone): zone is Record<string, unknown> => isObject(zone)) : []
    if (zones.length === 0) {
      return [{ key: `${wellId}:full`, wellId, datasetId, curveId, topMd: null, baseMd: null }]
    }
    return zones.map((zone) => ({
      key: `${wellId}:${typeof zone.zone_id === 'string' ? zone.zone_id : 'full'}`,
      wellId,
      datasetId,
      curveId,
      topMd: numberFromUnknown(zone.top_md),
      baseMd: numberFromUnknown(zone.base_md),
    }))
  })
}

async function computeScopedGuideRowStats(rows: ScopedGuideRow[]) {
  const cache = new Map<string, GuideCurveData>()
  const entries = await Promise.all(rows.map(async (row) => {
    const cached = cache.get(row.curveId)
    const data = cached ?? await fetchBackendJson<GuideCurveData>(`/curve-data/${row.curveId}?max_points=20000`)
    if (!cached) cache.set(row.curveId, data)
    const values = clippedValues(data, row.topMd, row.baseMd)
    return { key: row.key, values, stats: computeGuideStats(values) }
  }))
  return {
    byRow: Object.fromEntries(entries.map((entry) => [entry.key, entry.stats])),
    globalStats: computeGuideStats(entries.flatMap((entry) => entry.values)),
  }
}

function clippedValues(data: GuideCurveData, topMd: number | null, baseMd: number | null) {
  const depth = Array.isArray(data.depth) ? data.depth : []
  const values = Array.isArray(data.value) ? data.value : []
  return depth.flatMap((depthValue, index) => {
    const value = values[index]
    if (!Number.isFinite(depthValue) || !Number.isFinite(value ?? NaN)) return []
    if (topMd != null && baseMd != null && (depthValue < topMd || depthValue > baseMd)) return []
    return [Number(value)]
  })
}

function selectScopedGuideRow(
  rows: ScopedGuideRow[],
  plan: UserNodeWellCanvasPlan,
  inputCurveId: string,
) {
  const sameWell = rows.filter((row) => row.wellId === plan.wellId)
  const sameCurve = sameWell.filter((row) => row.curveId === inputCurveId)
  const sameDataset = sameCurve.filter((row) => row.datasetId === plan.datasetId)
  return sameDataset[0] ?? sameCurve[0] ?? sameWell[0] ?? null
}

function readRowOverride(params: Record<string, unknown>, rowKey: string) {
  const overrides = isObject(params.endpoint_overrides) ? params.endpoint_overrides : null
  return overrides && isObject(overrides[rowKey]) ? overrides[rowKey] : null
}

function matchScopedRows(rows: Record<string, unknown>[], input: UserNodeWellCanvasLaunchRequest['node']['inputs'][number]) {
  return rows.filter((row) => {
    const requirements = input.requirements
    if (requirements.measurements.length > 0 && typeof row.measurement === 'string' && !requirements.measurements.includes(row.measurement)) return false
    if (requirements.curve_names.length > 0 && typeof row.curve_name === 'string' && !requirements.curve_names.includes(row.curve_name)) return false
    if (requirements.dataset_types.length > 0 && typeof row.dataset_type === 'string' && !requirements.dataset_types.includes(row.dataset_type)) return false
    return true
  })
}

function selectUniqueCurveId(rows: Record<string, unknown>[]) {
  const curveIds = Array.from(new Set(rows
    .map((row) => (typeof row.curve_id === 'string' ? row.curve_id : null))
    .filter((value): value is string => Boolean(value))))
  return curveIds.length === 1 ? curveIds[0] : null
}

function inferGuideSource(
  paramId: string,
  endpoint: 'min' | 'max' | 'value',
  fallback: unknown,
  params: Record<string, unknown>,
) {
  const explicitSource = readGuideSource(params[`${paramId}_source`])
  if (explicitSource) return explicitSource
  const direct = numberFromUnknown(params[paramId])
  const manual = numberFromUnknown(params[`${paramId}_manual`])
  if (direct != null || manual != null) {
    if (endpoint === 'min' && paramId === 'gr_min' && direct === 10) return 'default_10'
    if (endpoint === 'max' && paramId === 'gr_max' && direct === 150) return 'default_150'
    return 'manual'
  }
  if (endpoint === 'value') return 'manual'
  if (endpoint === 'min' && paramId === 'gr_min' && numberFromUnknown(fallback) === 10) return 'default_10'
  if (endpoint === 'max' && paramId === 'gr_max' && numberFromUnknown(fallback) === 150) return 'default_150'
  return endpoint === 'min' ? 'p5' : 'p95'
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value != null
}
