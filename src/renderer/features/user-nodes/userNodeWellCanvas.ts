import type { CurveOnTrack } from '../canvas-engine/models'
import { fetchBackendJson } from '../../lib/backendClient'
import { getActiveWorkspaceTab } from '../../components/activeWorkspaceTab'
import { useAppStore } from '../../shared/stores/appStore'
import { useProjectStore } from '../../shared/stores/projectStore'
import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { useCanvasStore } from '../../stores/canvasStore'
import { useWorkspaceStore } from '../../stores/workspaceStore'
import { updateCanvasDocument, withUpdatedTimestamp } from '../../stores/slices/canvasHelpers'
import type { UserNodePersistedCurveOutput } from './types'
import type {
  BuiltTrack,
  CurveMetadata,
  EndpointGuidePlan,
  GuideCurveData,
  UserNodeWellCanvasInputPlan,
  UserNodeWellCanvasLaunchRequest,
  UserNodeWellCanvasOutputRef,
  UserNodeWellCanvasPlan,
  UserNodeWellCanvasTrackBinding,
} from './userNodeWellCanvasTypes'
import {
  DEFAULT_OUTPUT_CONFIG,
  isObject,
  numberFromUnknown,
  readCurveId,
} from './userNodeWellCanvasTypes'
import {
  inferGuideSource,
  materializeGuidePlans,
  matchScopedRows,
  resolveGuideEndpoint,
  resolveGuideValue,
  scopePlanRows,
  selectUniqueCurveId,
  uniqueWellIdsFromScope,
} from './userNodeWellCanvasGuides'
import {
  dispatchCurveReload,
  publishUserNodeOutputPreview,
  syncUserNodeWellCanvasOutputCurve,
  useUserNodeWellCanvasSync,
} from './userNodeWellCanvasSync'

export { syncUserNodeWellCanvasOutputCurve, useUserNodeWellCanvasSync }
export type { UserNodeWellCanvasLaunchRequest }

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
    ? makeBinding(request, outputIndex, output.curve_id, output.well_id, output.dataset_id, request.curveName ?? output.curve_name ?? null)
    : null
  return { wellId: output.well_id, wellName, datasetId: output.dataset_id, output, inputCurveId, guides, inputPlans, binding }
}

function createUserNodeWellCanvasPlanForScopeRow(
  request: UserNodeWellCanvasLaunchRequest,
  row: { wellId: string; wellName: string | null; datasetId: string | null; curveId: string | null },
  outputIndex: number,
): UserNodeWellCanvasPlan | null {
  const outputRef = { well_id: row.wellId, dataset_id: row.datasetId ?? '', source_curve_id: row.curveId }
  const inputPlans = resolveInputPlans(request, outputRef)
  if (inputPlans.length === 0) return null
  const inputCurveId = inputPlans[0]?.inputCurveId ?? null
  const guides = inputPlans[0]?.guides ?? []
  const binding = inputPlans.some((inputPlan) => inputPlan.guides.length > 0)
    ? makeBinding(request, outputIndex, '', row.wellId, row.datasetId ?? '', request.curveName ?? null)
    : null
  return { wellId: row.wellId, wellName: row.wellName ?? row.wellId, datasetId: row.datasetId, output: null, inputCurveId, guides, inputPlans, binding }
}

function makeBinding(
  request: UserNodeWellCanvasLaunchRequest,
  outputIndex: number,
  outputCurveId: string,
  outputWellId: string,
  outputDatasetId: string,
  curveName: string | null,
): UserNodeWellCanvasTrackBinding {
  return {
    bindingId: crypto.randomUUID(),
    mode: request.mode,
    nodeId: request.node.id,
    params: { ...request.params },
    inputs: { ...(request.inputs ?? {}) },
    scope: request.scope ?? null,
    outputConfig: { ...(request.outputConfig ?? DEFAULT_OUTPUT_CONFIG) },
    curveName,
    writeEnabled: request.writeEnabled ?? true,
    workflowId: request.workflowId ?? null,
    workflowNodeId: request.workflowNodeId ?? null,
    scopedRowKey: null,
    outputIndex,
    outputCurveId,
    outputWellId,
    outputDatasetId,
  }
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
    tracks.push({
      trackId: crypto.randomUUID(),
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
      meta: binding ? { userNodeWellCanvasOutputBinding: { bindingId: binding.bindingId } } : undefined,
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
      ? { userNodeWellCanvasGuide: { bindingId: plan.binding.bindingId, paramId: guide.paramId, sourceId: guide.sourceId, manualId: guide.manualId } }
      : undefined,
  }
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

function readScopedRows(scope: unknown) {
  if (!isObject(scope) || !Array.isArray(scope.resolved)) return []
  return scope.resolved.filter((item): item is Record<string, unknown> => isObject(item))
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
