import type React from 'react';
import type { CanvasDocument } from '../../canvas-engine/models';
import type { CanvasLayoutTemplateId } from '../../canvas-engine/layoutTemplates';
import type { CurveDropTarget } from '../../canvas-engine/CanvasEngine';

export interface TrackLayoutContext {
    panelId: string;
    index: number;
    track: CanvasDocument['panels'][number]['tracks'][number];
}

export interface CanvasContextMenuState {
    x: number;
    y: number;
    localX: number;
    dropTarget: CurveDropTarget | null;
}

interface UseCanvasCallbacksParams {
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    primaryWellId: string | null;
    primaryWellName: string | null;
    nextCanvasName: string;
    selectedTrackContext: TrackLayoutContext | null;
    surfaceRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    engineRef: React.MutableRefObject<import('../../canvas-engine/CanvasEngine').CanvasEngine | null>;
    jumpDepthDraft: string;
    createCanvas: (name: string) => string;
    createCanvasFromTemplate: (templateId: CanvasLayoutTemplateId, wellId: string, wellName: string) => Promise<string>;
    setActiveCanvas: (canvasId: string) => void;
    reorderTrack: (canvasId: string, panelId: string, fromIndex: number, toIndex: number) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setError: (msg: string | null) => void;
    setCanvasContextMenu: (value: CanvasContextMenuState | null) => void;
    setIsJumpDepthOpen: (value: boolean) => void;
    setJumpDepthDraft: (value: string) => void;
}

export function useCanvasCallbacks(params: UseCanvasCallbacksParams) {
    const {
        activeCanvas,
        activeCanvasId,
        activeDepthRange,
        primaryWellId,
        primaryWellName,
        nextCanvasName,
        selectedTrackContext,
        surfaceRef,
        scrollRef,
        engineRef,
        jumpDepthDraft,
        createCanvas,
        createCanvasFromTemplate,
        setActiveCanvas,
        reorderTrack,
        updatePrimaryViewport,
        setError,
        setCanvasContextMenu,
        setIsJumpDepthOpen,
        setJumpDepthDraft,
    } = params;

    const handleCreateCanvas = (templateId: CanvasLayoutTemplateId) => {
        if (templateId === 'empty') {
            const canvasId = createCanvas(nextCanvasName);
            setActiveCanvas(canvasId);
            return;
        }
        if (!primaryWellId) {
            setError('Open a well before creating a template canvas');
            return;
        }
        const effectiveWellName = primaryWellName ?? 'Well';
        void createCanvasFromTemplate(templateId, primaryWellId, effectiveWellName)
            .then((canvasId) => { setActiveCanvas(canvasId); setError(null); })
            .catch((err: unknown) => { setError(err instanceof Error ? err.message : 'Failed to create template canvas'); });
    };

    const handleCanvasContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
        event.preventDefault();
        const isRightClick = event.button === 2 || event.buttons === 2;
        if (!isRightClick || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const surfaceRect = surfaceRef.current?.getBoundingClientRect();
        const scrollLeft = scrollRef.current?.scrollLeft ?? 0;
        const localX = surfaceRect ? event.clientX - surfaceRect.left + scrollLeft : event.clientX;
        const dropTarget = engineRef.current?.getDropTargetAtX(localX) ?? null;
        setCanvasContextMenu({ x: event.clientX, y: event.clientY, localX, dropTarget });
    };

    const clearCanvasContextMenu = () => setCanvasContextMenu(null);

    const moveSelectedTrack = (direction: -1 | 1) => {
        if (!activeCanvas || !activeCanvasId || !selectedTrackContext) return;
        const targetIndex = selectedTrackContext.index + direction;
        const panel = activeCanvas.panels.find((p) => p.panelId === selectedTrackContext.panelId);
        const panelTrackCount = panel ? panel.tracks.length : 0;
        if (targetIndex < 0 || targetIndex >= panelTrackCount) return;
        reorderTrack(activeCanvasId, selectedTrackContext.panelId, selectedTrackContext.index, targetIndex);
    };

    const submitJumpToDepth = () => {
        if (!activeCanvas) return;
        const visibleSpan = activeCanvas.masterViewport.depthTo - activeCanvas.masterViewport.depthFrom;
        const fullDepthFrom = activeDepthRange?.depthFrom ?? activeCanvas.masterViewport.depthFrom;
        const fullDepthTo = activeDepthRange?.depthTo ?? activeCanvas.masterViewport.depthTo;
        const targetDepth = Number.parseFloat(jumpDepthDraft);
        if (!Number.isFinite(targetDepth)) { setError('Depth must be a valid number'); return; }
        const maxDepthFrom = Math.max(fullDepthFrom, fullDepthTo - visibleSpan);
        const nextFrom = Math.min(Math.max(targetDepth - visibleSpan / 2, fullDepthFrom), maxDepthFrom);
        updatePrimaryViewport(nextFrom, nextFrom + visibleSpan);
        setIsJumpDepthOpen(false);
        setJumpDepthDraft('');
    };

    return {
        handleCreateCanvas,
        handleCanvasContextMenu,
        clearCanvasContextMenu,
        moveSelectedTrack,
        submitJumpToDepth,
    };
}
