import { useState } from 'react';
import type { CanvasEngine } from '../../canvas-engine/CanvasEngine';
import { CURVE_DRAG_MIME, type CurveDragPayload } from '../../../shared/types/drag';
import type { CurveOnTrack } from '../../canvas-engine/models';
import { handleDropCurve } from './dropCurveHandler';

interface CurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    display_defaults?: { color_hex: string; scale_min: number | null; scale_max: number | null; scale_type: 'linear' | 'log'; scale_reversed: boolean };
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
    onCanvasCreated?: (canvasId: string) => void;
}

export function useCanvasDragDrop(params: UseCanvasDragDropParams) {
    const { surfaceRef, scrollRef, engineRef, curveMetadataByWellRef, activeCanvas, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, addCurveToTrack, setError, onCanvasCreated } = params;
    const [isDragOver, setIsDragOver] = useState(false);

    const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
        if (!event.dataTransfer.types.includes(CURVE_DRAG_MIME)) return;
        event.preventDefault();
        setIsDragOver(true);
    };

    const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setIsDragOver(false);
    };

    const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setIsDragOver(false);
        const raw = event.dataTransfer.getData(CURVE_DRAG_MIME);
        if (!raw) return;
        try {
            const payload = JSON.parse(raw) as CurveDragPayload;
            const rect = surfaceRef.current?.getBoundingClientRect();
            const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
            const localX = rect ? event.clientX - rect.left + scrollLeft : event.clientX;
            void handleDropCurve({ payload, dropX: localX, curveMetadataByWellRef, engineRef, activeCanvas, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, addCurveToTrack, onCanvasCreated }).catch((err: unknown) => {
                setError(err instanceof Error ? err.message : 'Failed to add curve to Well Canvas');
            });
        } catch {
            setError('Could not read the dropped curve');
        }
    };

    return { isDragOver, handleDragOver, handleDragLeave, handleDrop };
}
