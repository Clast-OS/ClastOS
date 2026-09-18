import type { UserNodePersistedCurveOutput, UserNodeRecord, UserNodeRunResult } from './types'

export type LaunchMode = 'direct' | 'scoped'
export type GuideSource = 'p5' | 'p95' | 'min_value' | 'max_value' | 'mean' | 'median' | 'default_10' | 'default_150' | 'global_p5' | 'global_p95' | 'manual'

export interface CurveDisplayDefaults {
  color_hex: string
  scale_min: number | null
  scale_max: number | null
  scale_type: 'linear' | 'log'
  scale_reversed: boolean
  display_name?: string | null
}

export interface CurveMetadata {
  curve_id: string
  curve_name: string
  unit: string
  depth_from: number
  depth_to: number
  display_defaults?: CurveDisplayDefaults
}

export interface GuideStats {
  p5: number
  p95: number
  min_value: number
  max_value: number
  mean: number
  median: number
}

export interface GuideCurveData {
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

export interface UserNodeOutputCurvePreview {
  name: string | null
  unit: string | null
  depth: number[]
  values: Array<number | null>
}

export interface EndpointGuidePlan {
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

export interface ScopedGuideRow {
  key: string
  wellId: string
  datasetId: string
  curveId: string
  topMd: number | null
  baseMd: number | null
}

export interface UserNodeWellCanvasTrackBinding {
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

export interface UserNodeWellCanvasGuide {
  bindingId: string
  paramId: string
  sourceId: string | null
  manualId: string | null
}

export interface UserNodeWellCanvasOutputBinding {
  bindingId: string
}

export interface BuiltTrack {
  trackId: string
  width: number
  curves: import('../canvas-engine/models').CurveOnTrack[]
  grid: {
    vertical: 'major'
    horizontal: true
  }
  headerTemplate: 'classic'
  trackType: 'curve'
  label: string
  meta?: Record<string, unknown>
}

export interface UserNodeWellCanvasInputPlan {
  input: UserNodeWellCanvasLaunchRequest['node']['inputs'][number]
  inputCurveId: string
  guides: EndpointGuidePlan[]
}

export interface ScopePlanRow {
  wellId: string
  wellName: string | null
  datasetId: string | null
  curveId: string | null
}

export interface UserNodeWellCanvasOutputRef {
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

export interface UserNodeWellCanvasPlan {
  wellId: string
  wellName: string
  datasetId: string | null
  output: UserNodePersistedCurveOutput | null
  inputCurveId: string | null
  guides: EndpointGuidePlan[]
  inputPlans: UserNodeWellCanvasInputPlan[]
  binding: UserNodeWellCanvasTrackBinding | null
}

export const DEFAULT_OUTPUT_CONFIG = { target: 'parent', suffix: '', onConflict: 'overwrite' }
export const CURVE_DATA_READY_RETRIES = 6
export const CURVE_DATA_READY_DELAY_MS = 150
export const GUIDE_SOURCES = new Set<GuideSource>(['p5', 'p95', 'min_value', 'max_value', 'mean', 'median', 'default_10', 'default_150', 'global_p5', 'global_p95', 'manual'])

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value != null
}

export function numberFromUnknown(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function stringFromUnknown(value: unknown) {
  return typeof value === 'string' ? value : null
}

export function readCurveId(value: unknown): string | null {
  return isObject(value) && typeof value.curve_id === 'string' ? value.curve_id : null
}

export function readGuideSource(value: unknown): GuideSource | null {
  return typeof value === 'string' && GUIDE_SOURCES.has(value as GuideSource) ? value as GuideSource : null
}
