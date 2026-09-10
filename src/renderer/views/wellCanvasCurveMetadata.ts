export interface WellCanvasCurveMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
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
