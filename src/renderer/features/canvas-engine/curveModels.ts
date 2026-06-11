export type TrackHeaderTemplate = 'classic' | 'compact';
export type TrackType = 'curve' | 'depth' | 'zones';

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
    meta?: Record<string, unknown>;
}
