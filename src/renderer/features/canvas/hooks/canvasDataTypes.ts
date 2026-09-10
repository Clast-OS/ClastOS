import type { CanvasDocument } from '../../canvas-engine/models';

export interface CurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    dataset_name: string;
    point_count: number;
    depth_from: number;
    depth_to: number;
    display_defaults?: {
        color_hex: string;
        scale_min: number | null;
        scale_max: number | null;
        scale_type: 'linear' | 'log';
        scale_reversed: boolean;
    };
}

export interface CurveDataResponse {
    curve_id: string;
    curve_name: string;
    unit: string;
    depth_from: number;
    depth_to: number;
    depth: number[];
    value: Array<number | null>;
    quality_flags: number[];
    point_count: number;
    min_value: number | null;
    max_value: number | null;
    null_count: number;
}

export interface DepthRangeResponse {
    depth_from: number;
    depth_to: number;
}

export interface CanvasCurveRef {
    curveId: string;
    wellId: string;
    deferMissingRemoval?: boolean;
}

export interface UseCanvasDataParams {
    activeCanvasId: string | null;
    activeCanvas: CanvasDocument | null;
    currentProjectPath: string | null;
    removeCurveFromTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string) => void;
}
