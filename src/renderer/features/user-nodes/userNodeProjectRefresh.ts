import { useProjectStore } from '../../shared/stores/projectStore'
import { useCanvasStore } from '../../stores/canvasStore'
import type { UserNodePersistedCurveOutput, UserNodeRunResult } from './types'

const replacementRows = (item: UserNodePersistedCurveOutput): Array<UserNodePersistedCurveOutput & { replaced_curve_id: string }> => {
  if (typeof item.curve_id !== 'string' || typeof item.well_id !== 'string') return []
  const ids = Array.isArray(item.replaced_curve_ids) ? item.replaced_curve_ids : [item.replaced_curve_id]
  return ids.filter((id): id is string => typeof id === 'string').map((id) => ({ ...item, replaced_curve_id: id }))
}

function remapCanvasCurves(outputs: UserNodePersistedCurveOutput[]) {
  const next = outputs.flatMap(replacementRows)
  if (!next.length) return
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('clastos:curve-remapped', { detail: { replacedCurves: next } }))
  }
  const { canvases, retargetCurveProperties } = useCanvasStore.getState()
  canvases.forEach((canvas) => canvas.panels.forEach((panel) => panel.tracks.forEach((track) => track.curves.forEach((curve) => {
    const saved = next.find((item) => item.well_id === curve.wellId && item.replaced_curve_id === curve.curveId)
    if (!saved) return
    retargetCurveProperties(canvas.canvasId, panel.panelId, track.trackId, curve.instanceId, {
      curveId: saved.curve_id as string,
      curveName: typeof saved.curve_name === 'string' ? saved.curve_name : curve.curveName,
    })
  }))))
}

export function refreshProjectBrowserAfterPersistedCurves(outputs: UserNodePersistedCurveOutput[]): boolean {
  if (outputs.length === 0) return false
  remapCanvasCurves(outputs)
  void useProjectStore.getState().refreshProjectBrowser({ invalidateCanvas: false })
  return true
}

export function refreshProjectBrowserAfterUserNodePersist(result: UserNodeRunResult): void {
  if (result.status !== 'done') return
  refreshProjectBrowserAfterPersistedCurves(result.persisted_outputs)
}
