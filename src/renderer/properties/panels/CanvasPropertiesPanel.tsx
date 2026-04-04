import { useMemo } from 'react'
import type { PropertiesContext } from '../types'
import { useCanvasStore } from '../../stores/canvasStore'
import PropertiesPanel from '../../features/canvas-engine/PropertiesPanel'
import { usePropertiesPanelHandlers } from '../../features/canvas/hooks/usePropertiesPanelHandlers'

export default function CanvasPropertiesPanel({ context }: { context: PropertiesContext }) {
  const canvasId = context?.type === 'curve' || context?.type === 'shading' || context?.type === 'track'
    ? context.canvasId : null

  const canvases = useCanvasStore(s => s.canvases)
  const canvas = canvases.find(c => c.canvasId === canvasId) ?? null

  const curveContext = useMemo(() => {
    if (!canvas || (context?.type !== 'curve' && context?.type !== 'shading')) return null
    const panel = canvas.panels.find(p => p.tracks.some(t => t.trackId === context.trackId))
    if (!panel) return null
    const track = panel.tracks.find(t => t.trackId === context.trackId)
    if (!track) return null
    const curve = track.curves.find(c => c.instanceId === context.instanceId)
    if (!curve) return null
    return { panelId: panel.panelId, track, curve }
  }, [canvas, context])

  const track = useMemo(() => {
    if (!canvas || context?.type !== 'track') return null
    return canvas.panels.flatMap(p => p.tracks).find(t => t.trackId === context.trackId) ?? null
  }, [canvas, context])

  const selectedTrackContext = useMemo(() => {
    if (!canvas || context?.type !== 'track') return null
    const panel = canvas.panels.find(p => p.tracks.some(t => t.trackId === context.trackId))
    if (!panel) return null
    const idx = panel.tracks.findIndex(t => t.trackId === context.trackId)
    return { panelId: panel.panelId, index: idx, track: panel.tracks[idx] }
  }, [canvas, context])

  const handlers = usePropertiesPanelHandlers({
    activeCanvas: canvas,
    selectedCurveContext: curveContext,
    selectedTrack: track,
    selectedTrackContext,
    updateCurveProperties: useCanvasStore.getState().updateCurveProperties,
    updateTrackProperties: useCanvasStore.getState().updateTrackProperties,
    removeCurveFromTrack: useCanvasStore.getState().removeCurveFromTrack,
    removeTrack: useCanvasStore.getState().removeTrack,
    moveSelectedTrack: (dir: -1 | 1) => {
      if (!canvas || !selectedTrackContext) return
      const panel = canvas.panels.find(p => p.panelId === selectedTrackContext.panelId)
      if (!panel) return
      const src = selectedTrackContext.index
      const tgt = src + dir
      if (tgt < 0 || tgt >= panel.tracks.length) return
      useCanvasStore.getState().reorderTrack(canvas.canvasId, panel.panelId, src, tgt)
    },
  })

  const isShading = context?.type === 'shading'
  const isTrack = context?.type === 'track'

  return (
    <PropertiesPanel
      curve={curveContext?.curve ?? null}
      track={isTrack ? track : null}
      curveData={null}
      curveMetadata={null}
      subItem={isShading ? 'shading' : undefined}
      onClose={() => {}}
      {...handlers}
      curveIndex={curveContext ? curveContext.track.curves.findIndex(c => c.instanceId === curveContext.curve.instanceId) : undefined}
      totalCurves={curveContext?.track.curves.length}
    />
  )
}
