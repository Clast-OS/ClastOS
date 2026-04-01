export interface AutoLayoutTrackResponse {
    curve_id: string;
    curve_name: string;
    unit: string;
    color_hex: string;
    scale_min: number | null;
    scale_max: number | null;
    scale_type: 'linear' | 'log';
    scale_reversed: boolean;
    track_width: number;
}

export interface AutoLayoutPanelResponse {
    panel_name: string;
    tracks: AutoLayoutTrackResponse[];
}

export interface AutoLayoutResponse {
    well_id: string;
    panels: AutoLayoutPanelResponse[];
}

export interface WellDepthRangeResponse {
    depth_from: number;
    depth_to: number;
}

export interface CurveTemplateMetadata {
    curve_id: string;
    curve_name: string;
    unit: string;
    quantity_type?: string | null;
    display_defaults?: {
        color_hex?: string;
        scale_min?: number | null;
        scale_max?: number | null;
        scale_type?: 'linear' | 'log';
        scale_reversed?: boolean;
        track_width?: number;
        palette?: string[];
    };
}
