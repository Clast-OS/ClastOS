import React from 'react';
import { Plus } from 'lucide-react';
import CanvasEmptyState from './CanvasEmptyState';
import type { CanvasDocument } from '../features/canvas-engine/models';
import type { TrackLayoutItem } from './useCanvasViewLayoutSelectors';

interface CanvasViewportProps {
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    containerRef: React.RefObject<HTMLDivElement | null>;
    canvasMinWidth: number;
    activeCanvas: CanvasDocument | null;
    trackLayoutItems: TrackLayoutItem[];
    isDragOver: boolean;
    onDragOver: (e: React.DragEvent<any>) => void;
    onDragLeave: (e: React.DragEvent<any>) => void;
    onDrop: (e: React.DragEvent<any>) => void;
    onContextMenu: (e: React.MouseEvent<any>) => void;
    onKeyDown: (e: React.KeyboardEvent<any>) => void;
    onMouseDown: (e: React.MouseEvent<any>) => void;
    handleTrackResizeStart: (panelId: string, trackId: string, e: React.MouseEvent<any>) => void;
    zonesOverlay?: React.ReactNode;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
    surfaceRef, scrollRef, containerRef, canvasMinWidth, activeCanvas, trackLayoutItems,
    isDragOver, onDragOver, onDragLeave, onDrop, onContextMenu, onKeyDown,
    onMouseDown, handleTrackResizeStart, zonesOverlay,
}) => (
    <div
        ref={surfaceRef}
        className="flex-1 relative overflow-hidden outline-none"
        tabIndex={0}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onContextMenu={onContextMenu}
        onKeyDown={onKeyDown}
        onMouseDown={onMouseDown}
    >
        <div ref={scrollRef} className="absolute inset-0 overflow-x-auto overflow-y-hidden" style={{ scrollbarGutter: 'stable' }}>
            <div className="relative h-full" style={{ width: '100%', minWidth: `${canvasMinWidth}px` }}>
                <div ref={containerRef} className="absolute inset-0" />
                {zonesOverlay}
                {activeCanvas && trackLayoutItems.map((item) => (
                    <div
                        key={`resize-${item.trackId}`}
                        className="absolute top-0 h-full w-[6px] cursor-col-resize z-30"
                        style={{ left: item.x + item.width - 3 }}
                        onMouseDown={(e) => handleTrackResizeStart(item.panelId, item.trackId, e)}
                    />
                ))}
            </div>
        </div>
        {!activeCanvas && <CanvasEmptyState />}
        {activeCanvas && activeCanvas.panels.every((p) => p.tracks.length === 0) && (
            <div className={`absolute inset-0 flex flex-col items-center justify-center transition-colors ${isDragOver ? 'bg-accentColor/5' : 'bg-transparent'}`}>
                <div className="w-14 h-14 rounded-full bg-surface flex items-center justify-center">
                    <Plus size={28} className={isDragOver ? 'text-accentColor' : 'text-borderColor'} />
                </div>
            </div>
        )}
    </div>
);
