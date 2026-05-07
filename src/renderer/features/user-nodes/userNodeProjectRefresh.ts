import { useProjectStore } from '../../shared/stores/projectStore'
import { useCanvasStore } from '../../stores/canvasStore'
import type { UserNodeRunResult } from './types'

function remapCanvasCurves(outputs: Record<string, unknown>[]) {
  const next = outputs.filter((item) => typeof item.curve_id === 'string' && typeof item.replaced_curve_id === 'string' && typeof item.well_id === 'string')
  if (!next.length) return
  const { canvases, updateCurveProperties } = useCanvasStore.getState()
  canvases.forEach((canvas) => canvas.panels.forEach((panel) => panel.tracks.forEach((track) => track.curves.forEach((curve) => {
    const saved = next.find((item) => item.well_id === curve.wellId && item.replaced_curve_id === curve.curveId)
    if (!saved) return
    updateCurveProperties(canvas.canvasId, panel.panelId, track.trackId, curve.instanceId, {
      curveId: saved.curve_id as string,
      curveName: typeof saved.curve_name === 'string' ? saved.curve_name : curve.curveName,
    })
  }))))
}

export function refreshProjectBrowserAfterPersistedCurves(outputs: Record<string, unknown>[]): boolean {
  if (outputs.length === 0) return false
  remapCanvasCurves(outputs)
  void useProjectStore.getState().refreshProjectBrowser().then(() => {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return
    window.dispatchEvent(new Event('clastos:well-loaded'))
  })
  return true
}

export function refreshProjectBrowserAfterUserNodePersist(result: UserNodeRunResult): void {
  if (result.status !== 'done') return
  refreshProjectBrowserAfterPersistedCurves(result.persisted_outputs)
}
