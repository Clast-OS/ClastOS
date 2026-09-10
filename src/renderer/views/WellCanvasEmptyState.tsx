import type React from 'react';
import { useCanvasDragDrop } from '../features/canvas/hooks/useCanvasDragDrop';
import type { CanvasEngine } from '../features/canvas-engine/CanvasEngine';
import type { CurveOnTrack } from '../features/canvas-engine/models';
import type { WellCanvasCurveMetadata } from './wellCanvasCurveMetadata';

export function WellCanvasEmptyState({
    surfaceRef, scrollRef, engineRef, curveMetadataByWellRef, createCanvas, setActiveCanvas, setActiveWell, addTrack, updateTrackProperties, updatePanelViewport, addCurveToTrack, setError, onCanvasCreated, nextCanvasName,
}: {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    engineRef: React.RefObject<CanvasEngine | null>;
    curveMetadataByWellRef: React.RefObject<Record<string, WellCanvasCurveMetadata[]>>;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    setActiveWell: (wellId: string, wellName: string) => void;
    addTrack: (canvasId: string, panelId: string, insertIndex?: number) => string | null;
    updateTrackProperties: (canvasId: string, panelId: string, trackId: string, updates: Record<string, unknown>) => void;
    updatePanelViewport: (canvasId: string, panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
    addCurveToTrack: (canvasId: string, panelId: string, trackId: string, curve: Omit<CurveOnTrack, 'instanceId'>) => void;
    setError: (error: string | null) => void;
    onCanvasCreated: (canvasId: string) => void;
    nextCanvasName: string;
}) {
    const { handleDragOver, handleDragLeave, handleDrop } = useCanvasDragDrop({
        surfaceRef, scrollRef, engineRef, curveMetadataByWellRef, activeCanvas: null, nextCanvasName, createCanvas, setActiveCanvas, setActiveWell, addTrack, updateTrackProperties, updatePanelViewport, addCurveToTrack, setError, onCanvasCreated,
    });
    return (
        <div
            className="flex flex-col items-center justify-center h-full gap-3 text-slate-600 bg-base"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <p className="text-sm">Drop curves here to start</p>
            <p className="text-xs opacity-60">or double-click a well for auto-layout</p>
        </div>
    );
}
