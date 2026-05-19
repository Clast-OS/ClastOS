import type { MutableRefObject } from 'react';
import type { InteractionHandlers } from '../../../canvas-engine/CanvasInteractions';
import { useCanvasStore } from '../../../../stores/canvasStore';
import { usePropertiesStore } from '../../../../stores/propertiesStore';

type SubItem = 'curve' | 'shading' | null | undefined;

interface Params {
    canvasIdRef: MutableRefObject<string | null>;
    pendingAdditiveSelectRef: MutableRefObject<boolean>;
    setCursorPosition: (pos: { x: number; y: number } | null) => void;
}

function openCurveContext(canvasId: string | null, instanceId: string, subItem: SubItem) {
    if (!canvasId) return;
    const canvas = useCanvasStore.getState().canvases.find((c) => c.canvasId === canvasId);
    const track = canvas?.panels.flatMap((p) => p.tracks)
        .find((t) => t.curves.some((c) => c.instanceId === instanceId));
    if (!track) return;
    usePropertiesStore.getState().setContext({
        type: subItem === 'shading' ? 'shading' : 'curve',
        canvasId,
        trackId: track.trackId,
        instanceId,
    });
}

function openCanvasContext(canvasId: string | null) {
    if (canvasId) usePropertiesStore.getState().setContext({ type: 'canvas_document', canvasId });
    else usePropertiesStore.getState().clearContext();
}

export function createEngineInteractionHandlers(params: Params): InteractionHandlers {
    const { canvasIdRef, pendingAdditiveSelectRef, setCursorPosition } = params;
    return {
        onCurveSelect: (instanceId: string | null, subItem: SubItem, additive?: boolean) => {
            const state = useCanvasStore.getState();
            const canvasId = canvasIdRef.current;
            if (subItem === 'shading' && instanceId) {
                state.openPropertiesPanel();
                openCurveContext(canvasId, instanceId, subItem);
                return;
            }
            const shouldAdd = !!additive || (pendingAdditiveSelectRef.current && instanceId !== null);
            pendingAdditiveSelectRef.current = !!additive;
            state.selectCurve(instanceId, subItem, shouldAdd);
            if (instanceId) {
                state.openPropertiesPanel();
                openCurveContext(canvasId, instanceId, subItem);
                return;
            }
            pendingAdditiveSelectRef.current = false;
            openCanvasContext(canvasId);
        },
        onTrackSelect: (trackId: string | null) => {
            const state = useCanvasStore.getState();
            const canvasId = params.canvasIdRef.current;
            state.selectTrack(trackId);
            if (trackId && canvasId) {
                state.openPropertiesPanel();
                usePropertiesStore.getState().setContext({ type: 'track', canvasId, trackId });
            } else openCanvasContext(canvasId);
            pendingAdditiveSelectRef.current = false;
        },
        onViewportChange: (panelId: string, viewport: { depthFrom: number; depthTo: number }) => {
            const canvasId = canvasIdRef.current;
            if (canvasId) useCanvasStore.getState().updatePanelViewport(canvasId, panelId, viewport);
        },
        onCursorDepthChange: (depth: number | null) => useCanvasStore.getState().setCursorDepth(depth),
        onCursorPositionChange: setCursorPosition,
    };
}
