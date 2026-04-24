import { useShallow } from 'zustand/react/shallow';
import { useCanvasStore } from '../../../stores/canvasStore';

/**
 * Selects all canvas store state and actions needed by WellCanvasView.
 * Uses useShallow to avoid unnecessary re-renders.
 */
export function useCanvasStoreSelectors() {
    return useCanvasStore(useShallow((s) => ({
        canvases: s.canvases,
        activeCanvasId: s.activeCanvasId,
        activeWellId: s.activeWellId,
        selectedTrackId: s.selectedTrackId,
        selectedCurveInstanceId: s.selectedCurveInstanceId,
        selectedCurveSubItem: s.selectedCurveSubItem,
        selectedCurveInstanceIds: s.selectedCurveInstanceIds,
        inspectorItem: s.inspectorItem,
        cursorDepth: s.cursorDepth,
        isPropertiesPanelOpen: s.isPropertiesPanelOpen,
        crosshairEnabled: s.crosshairEnabled,
        saveStatusByCanvasId: s.saveStatusByCanvasId,
        createCanvas: s.createCanvas,
        createCanvasFromTemplate: s.createCanvasFromTemplate,
        deleteCanvas: s.deleteCanvas,
        renameCanvas: s.renameCanvas,
        reorderCanvases: s.reorderCanvases,
        setActiveCanvas: s.setActiveCanvas,
        setActiveWell: s.setActiveWell,
        selectCurve: s.selectCurve,
        selectTrack: s.selectTrack,
        closePropertiesPanel: s.closePropertiesPanel,
        addTrack: s.addTrack,
        addCurveToTrack: s.addCurveToTrack,
        updateCurveProperties: s.updateCurveProperties,
        updateTrackProperties: s.updateTrackProperties,
        reorderTrack: s.reorderTrack,
        updatePanelViewport: s.updatePanelViewport,
        removeCurveFromTrack: s.removeCurveFromTrack,
        removeTrack: s.removeTrack,
        saveCanvasesToDB: s.saveCanvasesToDB,
        toggleCrosshair: s.toggleCrosshair,
        zoneCreationTrackId: s.zoneCreationTrackId,
        setZoneCreationExitPromptTrackId: s.setZoneCreationExitPromptTrackId,
        finalizeZoneCreation: s.finalizeZoneCreation,
    })));
}
