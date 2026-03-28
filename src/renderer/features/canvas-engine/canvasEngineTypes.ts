import type { RenderTrack } from './types';

export interface CanvasEngineOptions {
    onCurveSelect?: (instanceId: string | null, subItem?: 'curve' | 'shading' | null, additive?: boolean) => void;
    onTrackSelect?: (trackId: string | null) => void;
    onViewportChange?: (panelId: string, viewport: { depthFrom: number; depthTo: number }) => void;
    onCursorDepthChange?: (depth: number | null) => void;
    onCursorPositionChange?: (position: { x: number; y: number } | null) => void;
}

export interface DepthRange {
    depthFrom: number;
    depthTo: number;
}

export type FlattenedTrack = RenderTrack & { panelId: string };
