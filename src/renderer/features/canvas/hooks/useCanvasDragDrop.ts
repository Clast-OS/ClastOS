import { useState } from 'react';
import type { CanvasEngine } from '../../canvas-engine/CanvasEngine';
import { CURVE_DRAG_MIME, DATASET_DRAG_MIME, type CurveDragPayload, type DatasetDragPayload } from '../../../shared/types/drag';
import type { CurveOnTrack, TrackType } from '../../canvas-engine/models';
import { handleDropCurve } from './dropCurveHandler';
import { handleDropDataset } from './dropDatasetHandler';

interface CurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    depth_from: number;
    depth_to: number;
    display_defaults?: { color_hex: string; scale_min: number | null; scale_max: number | null; scale_type: 'linear' | 'log'; scale_reversed: boolean };
}

interface UseCanvasDragDropParams {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    engineRef: React.RefObject<CanvasEngine | null>;
    curveMetadataByWellRef: React.RefObject<Record<string, CurveMetadata[]>>;
    activeCanvas: { canvasId: string; panels: Array<{ panelId: string; tracks: Array<{ trackId: string; trackType?: string; width: number; curves: CurveOnTrack[] }> }> } | null;
    nextCanvasName: string;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    setActiveWell: (wellId: string, wellName: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number, type?: TrackType) => string | null;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Record<string, unknown>) => void;
    updatePanelViewport: (canvasId: string, panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
    addCurveToTrack: (canvasId: string, panelId: string, trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
    setError: (error: string | null) => void;
    onCanvasCreated?: (canvasId: string) => void;
}

export function useCanvasDragDrop(params: UseCanvasDragDropParams) {
    const { surfaceRef, scrollRef, engineRef, curveMetadataByWellRef, activeCanvas, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, updateTrackProperties, updatePanelViewport, addCurveToTrack, setError, onCanvasCreated } = params;
    const [isDragOver, setIsDragOver] = useState(false);

    const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
        if (!event.dataTransfer.types.includes(CURVE_DRAG_MIME) && !event.dataTransfer.types.includes(DATASET_DRAG_MIME)) return;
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
        try {
            const rect = surfaceRef.current?.getBoundingClientRect();
            const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
            const localX = rect ? event.clientX - rect.left + scrollLeft : event.clientX;
            const rawDataset = event.dataTransfer.getData(DATASET_DRAG_MIME);
            if (rawDataset) {
                const payload = JSON.parse(rawDataset) as DatasetDragPayload;
                void handleDropDataset({ payload, dropX: localX, engineRef, activeCanvas, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, updateTrackProperties, updatePanelViewport, onCanvasCreated }).catch((err: unknown) => {
                    setError(err instanceof Error ? err.message : 'Failed to add dataset to Well Canvas');
                });
                return;
            }
            const rawCurve = event.dataTransfer.getData(CURVE_DRAG_MIME);
            if (!rawCurve) return;
            const payload = JSON.parse(rawCurve) as CurveDragPayload;
            void handleDropCurve({ payload, dropX: localX, curveMetadataByWellRef, engineRef, activeCanvas, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, addCurveToTrack, updatePanelViewport, onCanvasCreated }).catch((err: unknown) => {
                setError(err instanceof Error ? err.message : 'Failed to add curve to Well Canvas');
            });
        } catch {
            setError('Could not read the dropped item');
        }
    };

    return { isDragOver, handleDragOver, handleDragLeave, handleDrop };
}
