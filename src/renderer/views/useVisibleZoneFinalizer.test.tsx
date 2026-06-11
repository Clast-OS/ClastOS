// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCanvasStore } from '../stores/canvasStore';
import { useVisibleZoneFinalizer } from './useVisibleZoneFinalizer';

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noopFinalizer = async () => {};

afterEach(() => {
    document.body.innerHTML = '';
    useCanvasStore.setState({ finalizeZoneCreation: noopFinalizer });
});

describe('useVisibleZoneFinalizer', () => {
    it('updates the latest finalizer without rewriting the canvas store on rerender', async () => {
        useCanvasStore.setState({ finalizeZoneCreation: noopFinalizer });
        let finalizerChanges = 0;
        const unsubscribe = useCanvasStore.subscribe((state, previous) => {
            if (state.finalizeZoneCreation !== previous.finalizeZoneCreation) finalizerChanges += 1;
        });
        const first = vi.fn(async () => {});
        const second = vi.fn(async () => {});
        const host = document.createElement('div');
        const root = createRoot(host);

        function Test(props: { finalizeCreation: (fillGaps: boolean) => Promise<void> }) {
            useVisibleZoneFinalizer(props.finalizeCreation, true);
            return null;
        }

        await act(async () => {
            root.render(<Test finalizeCreation={first} />);
        });
        expect(finalizerChanges).toBe(1);

        await act(async () => {
            root.render(<Test finalizeCreation={second} />);
        });
        expect(finalizerChanges).toBe(1);

        await act(async () => {
            await useCanvasStore.getState().finalizeZoneCreation(true);
        });
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledWith(true);

        await act(async () => root.unmount());
        expect(finalizerChanges).toBe(2);
        unsubscribe();
    });

    it('does not install a hidden canvas finalizer', async () => {
        useCanvasStore.setState({ finalizeZoneCreation: noopFinalizer });
        const hidden = vi.fn(async () => {});
        const host = document.createElement('div');
        const root = createRoot(host);

        function Test() {
            useVisibleZoneFinalizer(hidden, false);
            return null;
        }

        await act(async () => {
            root.render(<Test />);
        });
        expect(useCanvasStore.getState().finalizeZoneCreation).toBe(noopFinalizer);
        await act(async () => root.unmount());
    });
});
