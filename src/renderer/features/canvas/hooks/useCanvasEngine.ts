import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { CanvasEngine } from '../../canvas-engine/CanvasEngine';
import type { CanvasDocument, CurveData } from '../../canvas-engine/models';
import type { CanvasTheme } from '../../crossplot/types';
import { formationTopsApi } from '../../../lib/formationTopsApi';
import { useCanvasStore } from '../../../stores/canvasStore';

interface UseCanvasEngineParams {
    containerRef: MutableRefObject<HTMLDivElement | null>;
    pendingAdditiveSelectRef: MutableRefObject<boolean>;
    setCursorPosition: (pos: { x: number; y: number } | null) => void;
    activeTheme: CanvasTheme;
    activeWellId: string | null;
    activeCanvas: CanvasDocument | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    curveDataMapRef: MutableRefObject<Map<string, CurveData>>;
    curveDataVersion: number;
    selectedTrackId: string | null;
    selectedCurveInstanceId: string | null;
    selectedCurveInstanceIds: string[];
    unitSystem: 'ft' | 'm' | null;
    crosshairEnabled: boolean;
    isVisible: boolean;
    selectedDepths: string[];
    selectionColor: string;
    activeCanvasId: string | null;
    cursorDepth: number | null;
}

export function useCanvasEngine({
    containerRef,
    pendingAdditiveSelectRef,
    setCursorPosition,
    activeTheme,
    activeWellId,
    activeCanvas,
    activeDepthRange,
    curveDataMapRef,
    curveDataVersion,
    selectedTrackId,
    selectedCurveInstanceId,
    selectedCurveInstanceIds,
    unitSystem,
    crosshairEnabled,
    isVisible,
    selectedDepths,
    selectionColor,
    activeCanvasId,
    cursorDepth,
}: UseCanvasEngineParams) {
    const engineRef = useRef<CanvasEngine | null>(null);
    const linkedSelectionSignatureRef = useRef('');

    // Init/destroy Pixi engine
    useEffect(() => {
        if (!containerRef.current) {
            return;
        }

        const engine = new CanvasEngine(containerRef.current, {
            onCurveSelect: (instanceId, subItem, additive) => {
                const state = useCanvasStore.getState();
                const shouldAdd =
                    !!additive
                    || (pendingAdditiveSelectRef.current && instanceId !== null);
                pendingAdditiveSelectRef.current = !!additive;
                state.selectCurve(instanceId, subItem as any, shouldAdd);
                if (instanceId) {
                    state.openPropertiesPanel();
                } else {
                    pendingAdditiveSelectRef.current = false;
                }
            },
            onTrackSelect: (trackId) => {
                const state = useCanvasStore.getState();
                state.selectTrack(trackId);
                if (trackId) {
                    state.openPropertiesPanel();
                }
                pendingAdditiveSelectRef.current = false;
            },
            onViewportChange: (panelId, viewport) => {
                const state = useCanvasStore.getState();
                if (state.activeCanvasId) {
                    state.updatePanelViewport(state.activeCanvasId, panelId, viewport);
                }
            },
            onCursorDepthChange: (depth) => useCanvasStore.getState().setCursorDepth(depth),
            onCursorPositionChange: setCursorPosition,
        });

        engineRef.current = engine;
        return () => {
            engine.destroy();
            engineRef.current = null;
        };
    }, []);

    // Theme sync
    useEffect(() => {
        if (engineRef.current && activeTheme) {
            engineRef.current.setTheme(activeTheme);
        }
    }, [activeTheme]);

    // Load formation tops when active well changes
    useEffect(() => {
        if (!engineRef.current || !activeWellId) {
            return;
        }

        const controller = new AbortController();
        formationTopsApi.getFormationTops(activeWellId, controller.signal).then((response) => {
            if (!controller.signal.aborted && engineRef.current) {
                const tops = (response.formation_tops ?? []).map((top) => ({
                    top_id: '',
                    formation_name: top.formation_name,
                    top_depth_md: top.depth,
                    base_depth_md: null,
                    group_name: null,
                    lithology: null,
                    confidence: 'medium' as const,
                    method: null,
                    notes: null,
                    interpretation_date: new Date().toISOString().split('T')[0],
                }));
                engineRef.current.setFormationTops(tops);
            }
        }).catch((err) => {
            if (err instanceof Error && err.name !== 'AbortError') {
                console.error('Failed to load formation tops:', err);
            }
        });

        return () => controller.abort();
    }, [activeWellId]);

    // Crosshair toggle
    useEffect(() => {
        engineRef.current?.setCrosshairEnabled(crosshairEnabled);
    }, [crosshairEnabled]);

    // Push canvas + curve data to engine
    useEffect(() => {
        if (!engineRef.current) {
            return;
        }

        engineRef.current.setCanvas(
            activeCanvas,
            curveDataMapRef.current,
            activeDepthRange,
            selectedTrackId,
            selectedCurveInstanceId,
            selectedCurveInstanceIds,
            unitSystem,
        );
    }, [
        activeCanvas,
        activeDepthRange,
        curveDataVersion,
        selectedTrackId,
        selectedCurveInstanceId,
        selectedCurveInstanceIds,
        unitSystem,
    ]);

    // Rendering toggle
    useEffect(() => {
        engineRef.current?.setRenderingEnabled(isVisible);
    }, [isVisible]);

    // Selection highlights
    useEffect(() => {
        engineRef.current?.setSelectedDepths(selectedDepths || [], selectionColor);
    }, [selectedDepths, selectionColor]);

    // Linked selection
    useEffect(() => {
        if (!activeCanvasId || !activeCanvas || cursorDepth === null) {
            if (linkedSelectionSignatureRef.current !== '') {
                useCanvasStore.getState().clearLinkedSelection();
                linkedSelectionSignatureRef.current = '';
            }
            return;
        }

        const visibleCurveInstanceIds = activeCanvas.panels.flatMap((panel) =>
            panel.tracks.flatMap((track) =>
                track.curves.filter((curve) => curve.visible).map((curve) => curve.instanceId),
            ),
        );
        const selectionDepth = Number(cursorDepth.toFixed(2));
        const signature = `${activeCanvasId}|${selectionDepth}|${visibleCurveInstanceIds.join(',')}`;
        if (signature === linkedSelectionSignatureRef.current) {
            return;
        }

        linkedSelectionSignatureRef.current = signature;
        useCanvasStore.getState().setLinkedSelection({
            sourceCanvasId: activeCanvasId,
            depthFrom: selectionDepth,
            depthTo: selectionDepth,
            curveInstanceIds: visibleCurveInstanceIds,
        });
    }, [
        activeCanvas,
        activeCanvasId,
        cursorDepth,
    ]);

    return { engineRef };
}
