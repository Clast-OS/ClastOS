import type { Track, DepthTrack } from './trackModels';

export interface PanelViewport {
    depthFrom: number;
    depthTo: number;
}

export interface Panel {
    panelId: string;
    name: string;
    depthTrack: DepthTrack;
    tracks: Track[];
    viewport: PanelViewport;
    linkedToMaster: boolean;
}

export interface CanvasDocument {
    canvasId: string;
    name: string;
    panels: Panel[];
    masterViewport: PanelViewport;
    createdAt: string;
    updatedAt: string;
    /** Pixel width of the gap between adjacent well groups (default 48) */
    wellSeparatorWidth?: number;
}

export interface CurveData {
    curveId: string;
    curveName: string;
    unit: string;
    depthFrom: number;
    depthTo: number;
    depth: number[];
    value: Array<number | null>;
    qualityFlags: number[];
    minValue: number | null;
    maxValue: number | null;
    nullCount: number;
    pointCount: number;
}
