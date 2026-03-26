import type { StateCreator } from 'zustand';
import type { CanvasState } from './canvasStore.types';

export type InspectorSlice = Pick<
    CanvasState,
    | 'inspectorItem'
    | 'isPropertiesPanelOpen'
    | 'inspectProjectCurve'
    | 'inspectProjectDataset'
    | 'inspectProjectWell'
    | 'clearInspector'
    | 'openPropertiesPanel'
    | 'closePropertiesPanel'
    | 'togglePropertiesPanel'
>;

export const createInspectorSlice: StateCreator<CanvasState, [], [], InspectorSlice> = (set) => ({
    inspectorItem: null,
    isPropertiesPanelOpen: false,

    inspectProjectCurve: (curve) => {
        set({
            inspectorItem: { type: 'projectCurve', curve },
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            selectedTrackId: null,
            isPropertiesPanelOpen: true,
        });
    },

    inspectProjectDataset: (dataset) => {
        set({
            inspectorItem: { type: 'projectDataset', dataset },
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            selectedTrackId: null,
            isPropertiesPanelOpen: true,
        });
    },

    inspectProjectWell: (well) => {
        set({
            inspectorItem: { type: 'projectWell', well },
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            selectedTrackId: null,
            isPropertiesPanelOpen: true,
        });
    },

    clearInspector: () => {
        set({ inspectorItem: null });
    },

    openPropertiesPanel: () => {
        set({ isPropertiesPanelOpen: true });
    },

    closePropertiesPanel: () => {
        set({ isPropertiesPanelOpen: false });
    },

    togglePropertiesPanel: () => {
        set((state) => ({ isPropertiesPanelOpen: !state.isPropertiesPanelOpen }));
    },
});
