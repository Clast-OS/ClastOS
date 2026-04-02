import type { StateCreator } from 'zustand';
import type { CanvasState } from './canvasStore.types';
import {
    createEmptyCanvasDocument,
    initStoreRefs,
    scheduleCanvasSave,
} from './canvasHelpers';
import {
    createDeleteCanvas,
    createRenameCanvas,
    createReorderCanvases,
} from './canvasDocumentMutations';

export type DocumentSlice = Pick<
    CanvasState,
    | 'canvases'
    | 'saveStatusByCanvasId'
    | 'createCanvas'
    | 'deleteCanvas'
    | 'renameCanvas'
    | 'reorderCanvases'
>;

export const createDocumentSlice: StateCreator<CanvasState, [], [], DocumentSlice> = (set, get) => {
    initStoreRefs(set, get);

    return {
        canvases: [],
        saveStatusByCanvasId: {},

        createCanvas: (name) => {
            const canvas = createEmptyCanvasDocument(name);
            set((state) => ({
                canvases: [...state.canvases, canvas],
                activeCanvasId: canvas.canvasId,
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                selectedCurveInstanceIds: [],
            }));
            scheduleCanvasSave(canvas.canvasId, get);
            return canvas.canvasId;
        },

        deleteCanvas: createDeleteCanvas(get, set),
        renameCanvas: createRenameCanvas(set),
        reorderCanvases: createReorderCanvases(get, set),
    };
};
