// src/renderer/components/CanvasPropertiesWrapper.tsx
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../stores/canvasStore'
import PropertiesPanel from '../features/canvas-engine/PropertiesPanel'
import { useSelectedCurveContext, useSelectedTrack, useSelectedTrackContext } from '../views/useCanvasViewSelectors'
import { usePropertiesPanelHandlers } from '../features/canvas/hooks/usePropertiesPanelHandlers'

export default function CanvasPropertiesWrapper() {
  const {
    isPropertiesPanelOpen, activeCanvasId, canvases, selectedCurveInstanceId,
    selectedTrackId, selectedCurveSubItem, inspectorItem, closePropertiesPanel,
    updateCurveProperties, updateTrackProperties, removeCurveFromTrack, removeTrack, reorderTrack,
  } = useCanvasStore(useShallow((s) => ({
    isPropertiesPanelOpen: s.isPropertiesPanelOpen,
    activeCanvasId: s.activeCanvasId,
    canvases: s.canvases,
    selectedCurveInstanceId: s.selectedCurveInstanceId,
    selectedTrackId: s.selectedTrackId,
    selectedCurveSubItem: s.selectedCurveSubItem,
    inspectorItem: s.inspectorItem,
    closePropertiesPanel: s.closePropertiesPanel,
    updateCurveProperties: s.updateCurveProperties,
    updateTrackProperties: s.updateTrackProperties,
    removeCurveFromTrack: s.removeCurveFromTrack,
    removeTrack: s.removeTrack,
    reorderTrack: s.reorderTrack,
  })))

  const activeCanvas = canvases.find((c) => c.canvasId === activeCanvasId) ?? null
  const selCurveCtx = useSelectedCurveContext(activeCanvas, selectedCurveInstanceId)
  const selectedTrack = useSelectedTrack(activeCanvas, selectedTrackId)
  const selectedTrackCtx = useSelectedTrackContext(activeCanvas, selectedTrackId)

  const moveSelectedTrack = (direction: -1 | 1) => {
    if (!activeCanvasId || !selectedTrackCtx) return
    reorderTrack(activeCanvasId, selectedTrackCtx.panelId, selectedTrackCtx.index, selectedTrackCtx.index + direction)
  }

  const ppHandlers = usePropertiesPanelHandlers({
    activeCanvas, selectedCurveContext: selCurveCtx, selectedTrack,
    selectedTrackContext: selectedTrackCtx,
    updateCurveProperties, updateTrackProperties, removeCurveFromTrack, removeTrack, moveSelectedTrack,
  })

  if (!isPropertiesPanelOpen) return (
    <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
      Select a curve or track to see properties.
    </div>
  )

  return (
    <PropertiesPanel
      curve={selCurveCtx?.curve ?? null}
      subItem={selectedCurveSubItem}
      track={selectedTrack}
      curveData={null}
      curveMetadata={null}
      projectCurve={inspectorItem?.type === 'projectCurve' ? inspectorItem.curve : null}
      projectDataset={inspectorItem?.type === 'projectDataset' ? inspectorItem.dataset : null}
      projectWell={inspectorItem?.type === 'projectWell' ? inspectorItem.well : null}
      onClose={closePropertiesPanel}
      {...ppHandlers}
    />
  )
}
