import type { CanvasDocument } from '../../canvas-engine/models';
import type { CanvasLayoutTemplateId } from '../../canvas-engine/layoutTemplates';
import type { CanvasContextMenuState } from './useCanvasCallbacksTrack';

export interface TrackLayoutContext {
    panelId: string;
    index: number;
    track: CanvasDocument['panels'][number]['tracks'][number];
}

export interface UseCanvasCallbacksParams {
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
    createCanvasFromTemplate: (
        templateId: CanvasLayoutTemplateId, wellId: string, wellName: string,
    ) => Promise<string>;
    setActiveCanvas: (canvasId: string) => void;
    bindCanvasToView: (canvasId: string) => void;
    reorderTrack: (
        canvasId: string, panelId: string, fromIndex: number, toIndex: number,
    ) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setError: (msg: string | null) => void;
    setCanvasContextMenu: (value: CanvasContextMenuState | null) => void;
    setIsJumpDepthOpen: (value: boolean) => void;
    setJumpDepthDraft: (value: string) => void;
}
