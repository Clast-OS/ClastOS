/**
 * Cross-feature selection state.
 *
 * Ownership rules:
 *  - Canvas feature WRITES: setSelection (source='canvas')
 *  - Crossplot feature WRITES: setSelection (source='crossplot')
 *  - Agent feature WRITES: setSelection (source='agent')
 *  - All features READ: selectedDepths, selectionSource, selectionColor, selectedWellId
 *
 * Note: cursorDepth (the interactive crosshair depth) lives in canvasStore
 * because it is driven exclusively by the canvas engine. StatusBar reads it
 * from canvasStore directly.
 *
 * This store lives in shared/ because multiple features read and write it.
 * Each feature writes only selections it originates.
 */
import { create } from 'zustand';

export type SelectionSource = 'crossplot' | 'canvas' | 'agent' | null;

interface SelectionState {
    /** Depth-point identifiers: "wellId|depth" strings */
    selectedDepths: string[];
    selectedWellId: string | null;
    selectionSource: SelectionSource;
    selectionColor: string;

    setSelection: (depths: string[], wellId: string | null, source: SelectionSource) => void;
    clearSelection: () => void;
    setSelectionColor: (color: string) => void;
}

export const useSelectionStore = create<SelectionState>((set) => ({
    selectedDepths: [],
    selectedWellId: null,
    selectionSource: null,
    selectionColor: 'var(--color-agent)',

    setSelection: (depths, wellId, source) =>
        set({ selectedDepths: depths, selectedWellId: wellId, selectionSource: source }),
    clearSelection: () =>
        set({ selectedDepths: [], selectedWellId: null, selectionSource: null }),
    setSelectionColor: (color) => set({ selectionColor: color }),
}));
