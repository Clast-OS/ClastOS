import type { StateCreator } from 'zustand';
import type { CanvasState } from './canvasStore.types';
import {
    createEmptyCanvasDocument,
    initStoreRefs,
    markDirty,
} from './canvasHelpers';
import {
    createDeleteCanvas,
    createRenameCanvas,
    createReorderCanvases,
    createSetWellSeparatorWidth,
} from './canvasDocumentMutations';

export type DocumentSlice = Pick<
    CanvasState,
    | 'canvases'
    | 'saveStatusByCanvasId'
    | 'isDirty'
    | 'createCanvas'
    | 'deleteCanvas'
    | 'renameCanvas'
    | 'reorderCanvases'
    | 'setWellSeparatorWidth'
>;

export const createDocumentSlice: StateCreator<CanvasState, [], [], DocumentSlice> = (set, get) => {
    initStoreRefs(set, get);

    return {
        canvases: [],
        saveStatusByCanvasId: {},
        isDirty: {},

        createCanvas: (name) => {
            const canvas = createEmptyCanvasDocument(name);
            set((state) => ({
                canvases: [...state.canvases, canvas],
                activeCanvasId: canvas.canvasId,
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                selectedCurveInstanceIds: [],
            }));
            markDirty(canvas.canvasId);
            return canvas.canvasId;
        },

        deleteCanvas: createDeleteCanvas(get, set),
        renameCanvas: createRenameCanvas(set),
        reorderCanvases: createReorderCanvases(get, set),
        setWellSeparatorWidth: createSetWellSeparatorWidth(set),
    };
};
