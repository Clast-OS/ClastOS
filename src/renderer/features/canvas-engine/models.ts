export type TrackHeaderTemplate = 'classic' | 'compact';
export type TrackType = 'curve' | 'depth';

export interface CurveOnTrack {
    instanceId: string;
    curveId: string;
    curveName: string;
    wellId: string;
    wellName: string;
    color: string;
    lineWidth: 1 | 2 | 3;
    opacity: number;
    scaleMin: number;
    scaleMax: number;
    scaleType: 'linear' | 'log';
    scaleReversed: boolean;
    visible: boolean;
    displayName?: string;
    labelFontSize?: number;
    labelFontWeight?: 'normal' | 'bold';
    labelFontStyle?: 'normal' | 'italic';
    fill?: {
        mode: 'none' | 'left' | 'right' | 'reference' | 'between';
        referenceValue?: number;
        targetCurveId?: string;
        color?: string;
        positiveColor?: string;
        negativeColor?: string;
        opacity?: number;
        displayName?: string;
        labelFontSize?: number;
        labelFontWeight?: 'normal' | 'bold';
        labelFontStyle?: 'normal' | 'italic';
        order?: number;
    };
    unit?: string;
}

export interface Track {
    trackId: string;
    width: number;
    curves: CurveOnTrack[];
    trackType?: TrackType;
    grid?: {
        vertical: 'none' | 'major' | 'minor' | 'custom';
        verticalDivisions?: number;
        horizontal: boolean;
        horizontalInterval?: number | null;
        gridZOrder?: 'above' | 'below';
    };
    label?: string;
    headerTemplate?: TrackHeaderTemplate;
}

export interface DepthTrack {
    width: number;
}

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
