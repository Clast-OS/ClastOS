import { useState } from 'react';
import type { CanvasEngine } from '../../canvas-engine/CanvasEngine';
import { CURVE_DRAG_MIME, type CurveDragPayload } from '../../../shared/types/drag';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { fetchBackendJson } from '../../../lib/backendClient';
import { useCanvasStore } from '../../../stores/canvasStore';

interface CurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    dataset_name: string;
    point_count: number;
    depth_from: number;
    depth_to: number;
    display_defaults?: {
        color_hex: string;
        scale_min: number | null;
        scale_max: number | null;
        scale_type: 'linear' | 'log';
        scale_reversed: boolean;
    };
}

interface UseCanvasDragDropParams {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    engineRef: React.RefObject<CanvasEngine | null>;
    curveMetadataByWellRef: React.RefObject<Record<string, CurveMetadata[]>>;
    activeCanvas: { canvasId: string; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; trackType?: string; curves: CurveOnTrack[] }> }> } | null;
    nextCanvasName: string;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    setActiveWell: (wellId: string, wellName: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number) => string | null;
    addCurveToTrack: (canvasId: string, panelId: string, trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
    setError: (error: string | null) => void;
}

export function useCanvasDragDrop(params: UseCanvasDragDropParams) {
    const {
        surfaceRef,
        scrollRef,
        engineRef,
        curveMetadataByWellRef,
        activeCanvas,
        nextCanvasName,
        createCanvas,
        setActiveCanvas,
        setActiveWell,
        addTrack,
        addCurveToTrack,
        setError,
    } = params;

    const [isDragOver, setIsDragOver] = useState(false);

    const fetchCurveMetadata = async (payload: CurveDragPayload): Promise<CurveMetadata> => {
        const cachedCurves = curveMetadataByWellRef.current[payload.wellId];
        if (cachedCurves) {
            const curve = cachedCurves.find((item) => item.curve_id === payload.curveId);
            if (curve) {
                return curve;
            }
        }

        const curves = await fetchBackendJson<CurveMetadata[]>(`/curves?well_id=${payload.wellId}`);
        curveMetadataByWellRef.current[payload.wellId] = curves;
        const curve = curves.find((item) => item.curve_id === payload.curveId);

        if (!curve) {
            throw new Error(`${payload.curveName} is not available for this well`);
        }

        return curve;
    };

    const handleDropCurve = async (payload: CurveDragPayload, dropX: number) => {
        setActiveWell(payload.wellId, payload.wellName);

        let canvas = activeCanvas;
        let canvasId = canvas?.canvasId ?? null;
        if (!canvas) {
            canvasId = createCanvas(nextCanvasName);
            setActiveCanvas(canvasId);
        }

        if (canvasId) {
            canvas = useCanvasStore.getState().canvases.find((item) => item.canvasId === canvasId) ?? null;
        }

        if (!canvas) {
            throw new Error('Could not open a Well Canvas');
        }

        const primaryPanel = canvas.panels[0];
        if (!primaryPanel) {
            throw new Error('Well Canvas is missing its primary panel');
        }

        const curveMetadata = await fetchCurveMetadata(payload);
        const dropTarget = engineRef.current?.getDropTargetAtX(dropX) ?? null;
        let targetPanelId = dropTarget?.panelId ?? primaryPanel.panelId;
        let targetTrackId = dropTarget?.type === 'track' ? dropTarget.trackId : null;
        let insertIndex: number | undefined;

        if (dropTarget?.type === 'track') {
            const dropPanel = canvas.panels.find((panel) => panel.panelId === dropTarget.panelId);
            const dropTrack = dropPanel?.tracks.find((track) => track.trackId === dropTarget.trackId);
            if (dropTrack?.trackType === 'depth') {
                targetTrackId = null;
                const trackIndex = dropPanel?.tracks.findIndex((track) => track.trackId === dropTarget.trackId) ?? -1;
                if (trackIndex >= 0) {
                    insertIndex = trackIndex + 1;
                }
            }
        }

        if (!targetTrackId) {
            if (insertIndex === undefined && dropTarget?.type === 'insert') {
                insertIndex = dropTarget.insertIndex;
            }
            targetTrackId = addTrack(canvas.canvasId, targetPanelId, insertIndex);

            if (!targetTrackId && targetPanelId !== primaryPanel.panelId) {
                targetPanelId = primaryPanel.panelId;
                targetTrackId = addTrack(canvas.canvasId, targetPanelId);
            }
        }

        if (!targetTrackId) {
            throw new Error('Could not determine a target track');
        }

        const displayDefaults = curveMetadata.display_defaults ?? {
            color_hex: '#6B7280',
            scale_min: null,
            scale_max: null,
            scale_type: 'linear' as const,
            scale_reversed: false,
        };

        const curveOnTrack: Omit<CurveOnTrack, 'instanceId'> = {
            curveId: payload.curveId,
            curveName: payload.curveName,
            wellId: payload.wellId,
            wellName: payload.wellName,
            color: displayDefaults.color_hex,
            lineWidth: 2,
            opacity: 1,
            scaleMin: displayDefaults.scale_min ?? 0,
            scaleMax: displayDefaults.scale_max ?? 1,
            scaleType: displayDefaults.scale_type,
            scaleReversed: displayDefaults.scale_reversed,
            visible: true,
            unit: curveMetadata.unit || payload.unit,
        };

        addCurveToTrack(canvas.canvasId, targetPanelId, targetTrackId, curveOnTrack);
    };

    const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
        if (!event.dataTransfer.types.includes(CURVE_DRAG_MIME)) {
            return;
        }

        event.preventDefault();
        setIsDragOver(true);
    };

    const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
            return;
        }
        setIsDragOver(false);
    };

    const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsDragOver(false);
        const rawPayload = event.dataTransfer.getData(CURVE_DRAG_MIME);
        if (!rawPayload) {
            return;
        }

        try {
            const payload = JSON.parse(rawPayload) as CurveDragPayload;
            const surfaceRect = surfaceRef.current?.getBoundingClientRect();
            const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
            const localX = surfaceRect ? event.clientX - surfaceRect.left + scrollLeft : event.clientX;
            void handleDropCurve(payload, localX).catch((err: unknown) => {
                setError(err instanceof Error ? err.message : 'Failed to add curve to Well Canvas');
            });
        } catch (err) {
            setError('Could not read the dropped curve');
        }
    };

    return { isDragOver, handleDragOver, handleDragLeave, handleDrop };
}
