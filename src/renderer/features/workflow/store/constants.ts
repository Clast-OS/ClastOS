import type { OutputConfig } from '../editor/types'

export const DEFAULT_OUTPUT_CONFIG: OutputConfig = {
  target: 'parent',
  datasetName: '',
  suffix: '',
  onConflict: 'overwrite',
}

export const REMOVED_NODE_TYPES = new Set([
  'acoustic_dlis_load', 'canvas_view', 'crossplot', 'curve_output', 'curve_selector', 'vshale_linear', 'well_canvas', 'well_source',
])

export const DEFAULT_NODE_WIDTH_PX = 360
const MIN_NODE_WIDTH_PX = 280
const MAX_NODE_WIDTH_PX = 520
export const LEGACY_DEFAULT_PERCENT = 24

export const clampNodeWidth = (widthPx: number) => Math.max(MIN_NODE_WIDTH_PX, Math.min(MAX_NODE_WIDTH_PX, widthPx))
export const fromLegacyPercent = (widthPercent: number) => clampNodeWidth(Math.round((DEFAULT_NODE_WIDTH_PX * widthPercent) / LEGACY_DEFAULT_PERCENT))
