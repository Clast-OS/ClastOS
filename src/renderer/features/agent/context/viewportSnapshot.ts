import type { CanvasDocument } from '../../../features/canvas-engine/models'
import type { TrackScaleSnapshot } from './types'

export const getActiveCanvas = (canvases: CanvasDocument[], activeCanvasId: string | null) =>
  canvases.find((canvas) => canvas.canvasId === activeCanvasId) ?? null

export const getPrimaryWell = (canvas: CanvasDocument | null) => {
  if (!canvas) return { wellId: null, wellName: null }
  for (const panel of canvas.panels) {
    for (const track of panel.tracks) {
      const curve = track.curves[0]
      if (curve) return { wellId: curve.wellId, wellName: curve.wellName }
    }
  }
  return { wellId: null, wellName: null }
}

export const getCurveByInstance = (
  canvas: CanvasDocument | null,
  instanceId: string | null,
) => {
  if (!canvas || !instanceId) return null
  for (const panel of canvas.panels) {
    for (const track of panel.tracks) {
      const match = track.curves.find((curve) => curve.instanceId === instanceId)
      if (match) {
        return {
          curveId: match.curveId,
          curveName: match.displayName ?? match.curveName,
          wellId: match.wellId,
          wellName: match.wellName,
        }
      }
    }
  }
  return null
}

export const getViewportSnapshot = (canvas: CanvasDocument | null) => {
  if (!canvas) return { visible_curve_ids: [], track_scales: {}, depth_range: { top: null, base: null } }
  const visible_curve_ids: string[] = []
  const track_scales: Record<string, TrackScaleSnapshot> = {}
  for (const panel of canvas.panels) {
    for (const track of panel.tracks) {
      for (const curve of track.curves.filter((item) => item.visible)) {
        visible_curve_ids.push(curve.curveId)
        track_scales[curve.instanceId] = {
          curve_id: curve.curveId,
          curve_name: curve.curveName,
          min: curve.scaleMin,
          max: curve.scaleMax,
          unit: curve.unit ?? null,
          scale_type: curve.scaleType,
          reversed: curve.scaleReversed,
        }
      }
    }
  }
  return {
    visible_curve_ids,
    track_scales,
    depth_range: { top: canvas.masterViewport.depthFrom, base: canvas.masterViewport.depthTo },
  }
}
