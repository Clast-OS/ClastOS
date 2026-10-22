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
  dtwOptimize?: DepthAlignDtwOptimizeSettings
}

export interface DepthAlignDtwSettings {
  refProminence?: number
  /** Minimum feature spacing in depth units (converted to samples per curve's sampling step). */
  refSpacing?: number
  tgtProminence?: number
  tgtSpacing?: number
  windowSize?: number
  maxShift?: number
  maxStretch?: number
  /** Depth-unit floor beneath which matched pairs are pruned (already aligned). */
  minShift?: number
}

export const DEFAULT_DTW_SETTINGS: DepthAlignDtwSettings = {
  refProminence: 0.1, refSpacing: 10, tgtProminence: 0.1, tgtSpacing: 10,
  windowSize: 50, maxShift: 250, maxStretch: 2, minShift: 1,
}

/**
 * Optimized-DTW tuning knobs: the search ranges the optimizer sweeps while
 * hunting the best-per-interval DTW parameter set. Mirrors the shape of
 * DepthAlignDtwSettings so the properties tab can render it the same way.
 */
export interface DepthAlignDtwOptimizeSettings {
  /** Depth span of one optimization interval; 0 optimizes the whole interval in a single pass. */
  intervalLength?: number
  /** Fraction of intervalLength padded against both sides for match context at interval seams. */
  intervalOverlap?: number
  /** Candidate range for feature prominence (z-normalized), applied to both curves. */
  prominenceMin?: number
  prominenceMax?: number
  prominenceSteps?: number
  /** Candidate range for minimum feature spacing (depth units), applied to both curves. */
  spacingMin?: number
  spacingMax?: number
  spacingSteps?: number
  /** Candidate range for the cross-correlation window (samples each side). */
  windowMin?: number
  windowMax?: number
  windowSteps?: number
  /** Candidate range for maximum allowed tie-point shift (depth units). */
  maxShiftMin?: number
  maxShiftMax?: number
  maxShiftSteps?: number
  /** Maximum stretch ratio kept when merging anchors across intervals. */
  maxStretch?: number
}

export const DEFAULT_DTW_OPTIMIZE_SETTINGS: Required<DepthAlignDtwOptimizeSettings> = {
  intervalLength: 250, intervalOverlap: 0.25,
  prominenceMin: 0.05, prominenceMax: 0.8, prominenceSteps: 5,
  spacingMin: 5, spacingMax: 21, spacingSteps: 3,
  windowMin: 20, windowMax: 60, windowSteps: 3,
  maxShiftMin: 100, maxShiftMax: 400, maxShiftSteps: 3,
  maxStretch: 2,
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
