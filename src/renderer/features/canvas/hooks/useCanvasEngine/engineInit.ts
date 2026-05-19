import { useEffect, useRef, useState } from 'react';
import { CanvasEngine } from '../../../canvas-engine/CanvasEngine';
import { createEngineInteractionHandlers } from './engineInteractionHandlers';

export function useEngineInit(
    engineRef: React.MutableRefObject<CanvasEngine | null>,
    containerRef: React.RefObject<HTMLDivElement | null>,
    pendingAdditiveSelectRef: React.RefObject<boolean>,
    setCursorPosition: (pos: { x: number; y: number } | null) => void,
    instanceCanvasId: string | null,
) {
    const canvasIdRef = useRef(instanceCanvasId);
    const [engineReady, setEngineReady] = useState(false);
    const hasCanvas = instanceCanvasId !== null;

    useEffect(() => {
        canvasIdRef.current = instanceCanvasId;
    }, [instanceCanvasId]);

    useEffect(() => {
        if (!hasCanvas) return;
        if (!containerRef.current) return;
        let cancelled = false;

        const tryInit = () => {
            if (cancelled) return;
            const container = containerRef.current;
            if (!container) return;

            const { width, height } = container.getBoundingClientRect();
            if (width === 0 || height === 0) {
                requestAnimationFrame(tryInit);
                return;
            }

            const engine = new CanvasEngine(container, createEngineInteractionHandlers({
                canvasIdRef,
                pendingAdditiveSelectRef,
                setCursorPosition,
            }));
            engineRef.current = engine;
            setEngineReady(true);
        };

        requestAnimationFrame(tryInit);
        return () => {
            cancelled = true;
            engineRef.current?.destroy();
            engineRef.current = null;
            setEngineReady(false);
        };
    }, [containerRef, hasCanvas, pendingAdditiveSelectRef, setCursorPosition]);

    return { engineRef, engineReady };
}
