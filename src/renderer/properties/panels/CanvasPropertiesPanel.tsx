import { useMemo } from 'react'
import type { PropertiesContext } from '../types'
import { useCanvasStore } from '../../stores/canvasStore'
import PropertiesPanel from '../../features/canvas-engine/PropertiesPanel'
import { usePropertiesPanelHandlers } from '../../features/canvas/hooks/usePropertiesPanelHandlers'
import { resolveReferenceFillDefaults } from '../../features/canvas/hooks/useCurveFill'

export default function CanvasPropertiesPanel({ context }: { context: PropertiesContext }) {
  const isTrack = context?.type === 'track'; const isShading = context?.type === 'shading'
  const canvasId = isTrack || context?.type === 'curve' || isShading ? context.canvasId : null
  const canvas = useCanvasStore(s => s.canvases).find(c => c.canvasId === canvasId) ?? null
  const curveContext = useMemo(() => {
    if (!canvas || (context?.type !== 'curve' && !isShading)) return null
    const panel = canvas.panels.find(p => p.tracks.some(t => t.trackId === context.trackId))
    const track = panel?.tracks.find(t => t.trackId === context.trackId)
    const curve = track?.curves.find(c => c.instanceId === context.instanceId)
    return panel && track && curve ? { panelId: panel.panelId, track, curve } : null
  }, [canvas, context, isShading])
  const track = useMemo(() => {
    if (!canvas || !isTrack) return null
    return canvas.panels.flatMap(p => p.tracks).find(t => t.trackId === context.trackId) ?? null
  }, [canvas, context, isTrack])
  const selectedTrackContext = useMemo(() => {
    if (!canvas || !isTrack) return null
    const panel = canvas.panels.find(p => p.tracks.some(t => t.trackId === context.trackId))
    const index = panel?.tracks.findIndex(t => t.trackId === context.trackId) ?? -1
    return panel && index >= 0 ? { panelId: panel.panelId, index, track: panel.tracks[index] } : null
  }, [canvas, context, isTrack])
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
  const onApplyFill = useMemo(() => {
    if (!canvas || !curveContext) return undefined
    return (mode: 'left' | 'right' | 'reference') => {
      const { panelId, track: selectedTrack, curve } = curveContext
      const defaults = resolveReferenceFillDefaults(curve)
      const order = curve.fill?.order ?? 0
      useCanvasStore.getState().updateCurveProperties(canvas.canvasId, panelId, selectedTrack.trackId, curve.instanceId, { fill: { mode, ...defaults, order } })
    }
  }, [canvas, curveContext])
  if (!curveContext && !track) {
    return <div className="p-4 space-y-2 text-xs">
      <div className="text-slate-500 uppercase tracking-widest">{context?.type ?? 'unknown'}</div>
      <div className="text-slate-600">canvasId: {canvasId ?? 'null'}</div>
      <div className="text-slate-600">canvas: {canvas?.name ?? 'not found'}</div>
      <div className="text-slate-600">trackId: {isTrack ? context.trackId : 'n/a'}</div>
      <pre className="max-h-40 overflow-auto text-slate-700">{JSON.stringify(context, null, 2)}</pre></div>
  }
  return (
    <PropertiesPanel
      curve={curveContext?.curve ?? null}
      track={isTrack ? track : null}
      curveData={null}
      curveMetadata={null}
      subItem={isShading ? 'shading' : undefined}
      onClose={() => {}}
      {...handlers}
      onApplyFill={onApplyFill}
      curveIndex={curveContext?.track.curves.findIndex(c => c.instanceId === curveContext.curve.instanceId)}
      totalCurves={curveContext?.track.curves.length}
    />
  )
}
