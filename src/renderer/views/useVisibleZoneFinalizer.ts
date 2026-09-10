import { useCallback, useEffect, useRef } from 'react';
import { useCanvasStore } from '../stores/canvasStore';

type ZoneFinalizer = (fillGaps: boolean) => Promise<void>;

export function useVisibleZoneFinalizer(finalizeCreation: ZoneFinalizer, isVisible: boolean) {
    const finalizeCreationRef = useRef(finalizeCreation);
    finalizeCreationRef.current = finalizeCreation;

    const storeFinalizer = useCallback<ZoneFinalizer>((fillGaps) => {
        return finalizeCreationRef.current(fillGaps);
    }, []);

    useEffect(() => {
        if (!isVisible) return;
        const original = useCanvasStore.getState().finalizeZoneCreation;
        if (original !== storeFinalizer) {
            useCanvasStore.setState({ finalizeZoneCreation: storeFinalizer });
        }
        return () => {
            if (useCanvasStore.getState().finalizeZoneCreation === storeFinalizer) {
                useCanvasStore.setState({ finalizeZoneCreation: original });
            }
        };
    }, [isVisible, storeFinalizer]);
}
