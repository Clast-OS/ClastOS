import type { StateCreator } from 'zustand';
import type { CanvasState, LinkedSelectionState } from './canvasStore.types';
import { createSelectCurve } from './canvasSelectionCurve';
import { createSetActiveCanvas, createSetActiveWell, createSelectTrack } from './canvasSelectionCore';

export type SelectionSlice = Pick<
    CanvasState,
    | 'activeCanvasId'
    | 'activeWellId'
    | 'activeWellName'
    | 'selectedTrackId'
    | 'selectedCurveInstanceId'
    | 'selectedCurveInstanceIds'
    | 'selectedCurveSubItem'
    | 'linkedSelection'
    | 'setActiveCanvas'
    | 'setActiveWell'
    | 'selectCurve'
    | 'selectTrack'
    | 'setLinkedSelection'
    | 'clearLinkedSelection'
    | 'zoneCreationTrackId'
    | 'setZoneCreationTrackId'
    | 'finalizeZoneCreation'
>;

const createEmptyLinkedSelection = (): LinkedSelectionState => ({
    sourceCanvasId: null,
    depthFrom: null,
    depthTo: null,
    curveInstanceIds: [],
    updatedAt: null,
});

export const createSelectionSlice: StateCreator<CanvasState, [], [], SelectionSlice> = (set, get) => ({
    activeCanvasId: null,
    activeWellId: null,
    activeWellName: null,
    selectedTrackId: null,
    selectedCurveInstanceId: null,
    selectedCurveInstanceIds: [],
    selectedCurveSubItem: null,
    zoneCreationTrackId: null,
    linkedSelection: createEmptyLinkedSelection(),

    setActiveCanvas: createSetActiveCanvas(set),
    setActiveWell: createSetActiveWell(set),
    selectCurve: createSelectCurve(set),
    selectTrack: createSelectTrack(set, get),

    setZoneCreationTrackId: (trackId) => {
        set({ zoneCreationTrackId: trackId });
    },

    finalizeZoneCreation: async () => {
        // Overridden by session hook
    },

    setLinkedSelection: (selection) => {
        set({
            linkedSelection: {
                ...selection,
                updatedAt: new Date().toISOString(),
            },
        });
    },

    clearLinkedSelection: () => {
        set({ linkedSelection: createEmptyLinkedSelection() });
    },
});
