import { useEffect, useRef } from 'react';
import { CanvasEngine } from '../../../canvas-engine/CanvasEngine';
import { useCanvasStore } from '../../../../stores/canvasStore';

export function useEngineInit(
    containerRef: React.RefObject<HTMLDivElement | null>,
    pendingAdditiveSelectRef: React.RefObject<boolean>,
    setCursorPosition: (pos: { x: number; y: number } | null) => void,
) {
    const engineRef = useRef<CanvasEngine | null>(null);

    useEffect(() => {
        if (!containerRef.current) return;

        const tryInit = () => {
            const container = containerRef.current;
            if (!container) return;

            const { width, height } = container.getBoundingClientRect();
            if (width === 0 || height === 0) {
                requestAnimationFrame(tryInit);
                return;
            }

            const engine = new CanvasEngine(container, {
                onCurveSelect: (instanceId: string | null, subItem: 'curve' | 'shading' | null | undefined, additive?: boolean) => {
                    const state = useCanvasStore.getState();
                    const shouldAdd = !!additive || (pendingAdditiveSelectRef.current && instanceId !== null);
                    pendingAdditiveSelectRef.current = !!additive;
                    state.selectCurve(instanceId, subItem, shouldAdd);
                    if (instanceId) state.openPropertiesPanel();
                    else pendingAdditiveSelectRef.current = false;
                },
                onTrackSelect: (trackId: string | null) => {
                    const state = useCanvasStore.getState();
                    state.selectTrack(trackId);
                    if (trackId) state.openPropertiesPanel();
                    pendingAdditiveSelectRef.current = false;
                },
                onViewportChange: (panelId: string, viewport: { depthFrom: number; depthTo: number }) => {
                    const state = useCanvasStore.getState();
                    if (state.activeCanvasId) state.updatePanelViewport(state.activeCanvasId, panelId, viewport);
                },
                onCursorDepthChange: (depth: number | null) => useCanvasStore.getState().setCursorDepth(depth),
                onCursorPositionChange: setCursorPosition,
            });
            engineRef.current = engine;
        };

        requestAnimationFrame(tryInit);
        return () => { engineRef.current?.destroy(); engineRef.current = null; };
    }, []);

    return engineRef;
}
