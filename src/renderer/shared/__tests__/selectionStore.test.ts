/**
 * Regression test: selectionStore must remain stable.
 *
 * Guards the public contract of the shared selection store that is consumed by
 * both canvas and crossplot features.
 */
import { describe, it, expect } from 'vitest';
import { useSelectionStore } from '../stores/selectionStore';

const reset = () =>
    useSelectionStore.setState({
        selectedDepths: [],
        selectedWellId: null,
        selectionSource: null,
        selectionColor: '#8B5CF6',
    });

describe('selectionStore', () => {
    it('initializes with empty selection', () => {
        reset();
        const state = useSelectionStore.getState();
        expect(state.selectedDepths).toEqual([]);
        expect(state.selectedWellId).toBe(null);
        expect(state.selectionSource).toBe(null);
    });

    it('setSelection updates depths, wellId, and source', () => {
        reset();
        useSelectionStore.getState().setSelection(['w1|100', 'w1|200'], 'w1', 'canvas');

        const state = useSelectionStore.getState();
        expect(state.selectedDepths).toEqual(['w1|100', 'w1|200']);
        expect(state.selectedWellId).toBe('w1');
        expect(state.selectionSource).toBe('canvas');
    });

    it('clearSelection resets to empty state', () => {
        reset();
        useSelectionStore.getState().setSelection(['w1|100'], 'w1', 'canvas');
        useSelectionStore.getState().clearSelection();

        const state = useSelectionStore.getState();
        expect(state.selectedDepths).toEqual([]);
        expect(state.selectedWellId).toBe(null);
        expect(state.selectionSource).toBe(null);
    });

    it('setSelectionColor updates the selection color', () => {
        reset();
        useSelectionStore.getState().setSelectionColor('#FF0000');
        expect(useSelectionStore.getState().selectionColor).toBe('#FF0000');
    });

    it('crossplot and canvas sources are distinguishable', () => {
        reset();
        const { setSelection } = useSelectionStore.getState();

        setSelection(['w1|100'], 'w1', 'crossplot');
        expect(useSelectionStore.getState().selectionSource).toBe('crossplot');

        setSelection(['w2|200'], 'w2', 'canvas');
        expect(useSelectionStore.getState().selectionSource).toBe('canvas');
    });
});
