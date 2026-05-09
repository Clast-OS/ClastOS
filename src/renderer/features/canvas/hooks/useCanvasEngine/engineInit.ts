import { useEffect, useRef, useState } from 'react';
import { CanvasEngine } from '../../../canvas-engine/CanvasEngine';
import { useCanvasStore } from '../../../../stores/canvasStore';
import { usePropertiesStore } from '../../../../stores/propertiesStore';

export function useEngineInit(
    engineRef: React.MutableRefObject<CanvasEngine | null>,
    containerRef: React.RefObject<HTMLDivElement | null>,
    pendingAdditiveSelectRef: React.RefObject<boolean>,
    setCursorPosition: (pos: { x: number; y: number } | null) => void,
    instanceCanvasId: string | null,
) {
    const canvasIdRef = useRef(instanceCanvasId);
    const [engineReady, setEngineReady] = useState(false);

    useEffect(() => {
        canvasIdRef.current = instanceCanvasId;
    }, [instanceCanvasId]);

    useEffect(() => {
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

            const engine = new CanvasEngine(container, {
                onCurveSelect: (instanceId: string | null, subItem: 'curve' | 'shading' | null | undefined, additive?: boolean) => {
                    const state = useCanvasStore.getState();
                    const canvasId = canvasIdRef.current;
                    // Shading header clicks only open the shading panel — never touch curve selection state
                    if (subItem === 'shading' && instanceId) {
                        state.openPropertiesPanel();
                        const canvas = state.canvases.find(c => c.canvasId === canvasId);
                        const track = canvas?.panels.flatMap(p => p.tracks).find(t => t.curves.some(c => c.instanceId === instanceId));
                        if (track) {
                            usePropertiesStore.getState().setContext({ type: 'shading', canvasId: canvasId!, trackId: track.trackId, instanceId });
                        }
                        return;
                    }
                    const shouldAdd = !!additive || (pendingAdditiveSelectRef.current && instanceId !== null);
                    pendingAdditiveSelectRef.current = !!additive;
                    state.selectCurve(instanceId, subItem, shouldAdd);
                    if (instanceId) {
                        state.openPropertiesPanel();
                        const canvas = state.canvases.find(c => c.canvasId === canvasId);
                        const track = canvas?.panels.flatMap(p => p.tracks).find(t => t.curves.some(c => c.instanceId === instanceId));
                        if (track) {
                            usePropertiesStore.getState().setContext({ type: 'curve', canvasId: canvasId!, trackId: track.trackId, instanceId });
                        }
                    } else {
                        pendingAdditiveSelectRef.current = false;
                        if (canvasId) {
                            usePropertiesStore.getState().setContext({ type: 'canvas_document', canvasId });
                        } else {
                            usePropertiesStore.getState().clearContext();
                        }
                    }
                },
                onTrackSelect: (trackId: string | null) => {
                    const state = useCanvasStore.getState();
                    const canvasId = canvasIdRef.current;
                    state.selectTrack(trackId);
                    if (trackId) {
                        state.openPropertiesPanel();
                        usePropertiesStore.getState().setContext({
                            type: 'track',
                            canvasId: canvasId!,
                            trackId,
                        });
                    } else {
                        if (canvasId) {
                            usePropertiesStore.getState().setContext({ type: 'canvas_document', canvasId });
                        } else {
                            usePropertiesStore.getState().clearContext();
                        }
                    }
                    pendingAdditiveSelectRef.current = false;
                },
                onViewportChange: (panelId: string, viewport: { depthFrom: number; depthTo: number }) => {
                    const state = useCanvasStore.getState();
                    const canvasId = canvasIdRef.current;
                    if (canvasId) state.updatePanelViewport(canvasId, panelId, viewport);
                },
                onCursorDepthChange: (depth: number | null) => useCanvasStore.getState().setCursorDepth(depth),
                onCursorPositionChange: setCursorPosition,
            });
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
    }, [containerRef, pendingAdditiveSelectRef, setCursorPosition]);

    return { engineRef, engineReady };
}
