import type { StateCreator } from 'zustand';
import type { CanvasState } from './canvasStore.types';
import {
    saveFlashTimers,
    saveInFlight,
    saveTimers,
} from './canvasHelpers';
import { loadCanvasesFromDB } from './canvasPersistenceLoad';
import { openWellCanvasForWell, saveCanvasesToDB } from './canvasPersistenceSave';

export type PersistenceSlice = Pick<
    CanvasState,
    | 'loadCanvasesFromDB'
    | 'saveCanvasesToDB'
    | 'openWellCanvasForWell'
    | 'resetCanvasState'
>;

export const createPersistenceSlice: StateCreator<CanvasState, [], [], PersistenceSlice> = (set, get) => ({
    loadCanvasesFromDB: async () => {
        await loadCanvasesFromDB(get, set);
    },

    saveCanvasesToDB: async () => {
        await saveCanvasesToDB(get);
    },

    openWellCanvasForWell: async (wellId, wellName) => {
        return openWellCanvasForWell(wellId, wellName, get, set);
    },

    resetCanvasState: () => {
        saveTimers.forEach((timerId) => window.clearTimeout(timerId));
        saveTimers.clear();
        saveFlashTimers.forEach((timerId) => window.clearTimeout(timerId));
        saveFlashTimers.clear();
        saveInFlight.clear();

        set({
            canvases: [],
            activeCanvasId: null,
            activeWellId: null,
            activeWellName: null,
            selectedTrackId: null,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            inspectorItem: null,
            cursorDepth: null,
            linkedSelection: {
                sourceCanvasId: null,
                depthFrom: null,
                depthTo: null,
                curveInstanceIds: [],
                updatedAt: null,
            },
            isPropertiesPanelOpen: false,
            crosshairEnabled: true,
            saveStatusByCanvasId: {},
        });
    },
});
