/** Shared types for the Depth Alignment view. */

export interface DepthAlignCurveRef {
  curveId: string
  curveName: string
  unit: string
  wellId: string
  wellName: string
  measurement?: string | null
}

export interface DepthAlignAnchor {
  id: string
  refDepth: number
  tgtDepth: number
}

export interface DepthAlignConfig {
  wellId?: string | null
  wellName?: string | null
  reference?: DepthAlignCurveRef | null
  target?: DepthAlignCurveRef | null
  anchors?: DepthAlignAnchor[]
  outputCurveName?: string | null
  outputDatasetName?: string | null
  onConflict?: 'overwrite' | 'version'
  dtw?: DepthAlignDtwSettings
}

export interface DepthAlignDtwSettings {
  refProminence?: number
  refSpacing?: number
  tgtProminence?: number
  tgtSpacing?: number
  windowSize?: number
  maxShift?: number
  maxStretch?: number
  minShift?: number
}

export const DEFAULT_DTW_SETTINGS: DepthAlignDtwSettings = {
  refProminence: 0.1, refSpacing: 10, tgtProminence: 0.1, tgtSpacing: 10,
  windowSize: 50, maxShift: 250, maxStretch: 2, minShift: 1,
}

export interface CurveSeries {
  curve_id: string
  curve_name: string
  unit: string
  depth: number[]
  value: Array<number | null>
  depth_from: number
  depth_to: number
  point_count: number
  sampled: boolean
}

export interface SavedCurveMeta {
  curve_id: string
  curve_name: string
  unit: string
  point_count: number
  depth_from: number
  depth_to: number
  version_number: number
  dataset_id: string
  dataset_name: string
}

export interface AlignmentSummary {
  tie_points: number
  matched_points: number
  null_points: number
  mean_abs_shift: number
  max_abs_shift: number
}

export interface DepthAlignSaveResponse {
  curve: SavedCurveMeta
  summary: AlignmentSummary
}

export const DEFAULT_OUTPUT_DATASET = 'Aligned Logs'
export const DEFAULT_PREVIEW_POINTS = 750
