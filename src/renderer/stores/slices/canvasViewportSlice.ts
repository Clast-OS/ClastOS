import type { StateCreator } from 'zustand';
import type { CanvasState } from './canvasStore.types';

export type ViewportSlice = Pick<
    CanvasState,
    | 'cursorDepth'
    | 'crosshairEnabled'
    | 'setCursorDepth'
    | 'setCrosshairEnabled'
    | 'toggleCrosshair'
>;

export const createViewportSlice: StateCreator<CanvasState, [], [], ViewportSlice> = (set) => ({
    cursorDepth: null,
    crosshairEnabled: true,

    setCursorDepth: (depth) => {
        set({ cursorDepth: depth });
    },

    setCrosshairEnabled: (enabled) => {
        set({ crosshairEnabled: enabled });
    },

    toggleCrosshair: () => {
        set((state) => ({ crosshairEnabled: !state.crosshairEnabled }));
    },
});
