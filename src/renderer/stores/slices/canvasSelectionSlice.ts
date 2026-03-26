import type { StateCreator } from 'zustand';
import type { CanvasState, LinkedSelectionState } from './canvasStore.types';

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
    linkedSelection: createEmptyLinkedSelection(),

    setActiveCanvas: (canvasId) => {
        set({
            activeCanvasId: canvasId,
            selectedTrackId: null,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            isPropertiesPanelOpen: false,
        });
    },

    setActiveWell: (wellId, wellName) => {
        set({ activeWellId: wellId, activeWellName: wellName });
    },

    selectCurve: (instanceId: string | null, subItem: 'curve' | 'shading' | null = null, additive = false) => {
        set((state) => {
            if (!instanceId) {
                return {
                    selectedCurveInstanceId: null,
                    selectedCurveInstanceIds: [],
                    selectedCurveSubItem: null,
                    inspectorItem: state.inspectorItem,
                    isPropertiesPanelOpen: state.selectedTrackId !== null,
                };
            }

            if (additive) {
                const nextIds = state.selectedCurveInstanceIds.includes(instanceId)
                    ? state.selectedCurveInstanceIds.filter((id) => id !== instanceId)
                    : [...state.selectedCurveInstanceIds, instanceId];
                const trimmed = nextIds.slice(-2);
                return {
                    selectedCurveInstanceId: instanceId,
                    selectedCurveInstanceIds: trimmed.length > 0 ? trimmed : [instanceId],
                    selectedCurveSubItem: subItem,
                    inspectorItem: null,
                    isPropertiesPanelOpen: true,
                };
            }

            return {
                selectedCurveInstanceId: instanceId,
                selectedCurveInstanceIds: [instanceId],
                selectedCurveSubItem: subItem,
                inspectorItem: null,
                isPropertiesPanelOpen: true,
            };
        });
    },

    selectTrack: (trackId) => {
        set({
            selectedTrackId: trackId,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            inspectorItem: trackId ? null : get().inspectorItem,
            isPropertiesPanelOpen: trackId !== null,
        });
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
