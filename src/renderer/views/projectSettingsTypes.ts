export interface WellSummary {
    well_id: string;
    well_name: string;
}

export interface AutoLayoutTrack {
    curve_id: string;
    curve_name: string;
    color_hex: string;
    scale_min: number | null;
    scale_max: number | null;
    scale_type: string;
    scale_reversed: boolean;
}

export interface AutoLayoutPanel {
    panel_name: string;
    overlay_group: string;
    tracks: AutoLayoutTrack[];
}

export interface AutoLayoutResult {
    well_id: string;
    panels: AutoLayoutPanel[];
    unassigned: AutoLayoutTrack[];
}

export const formatNumber = (value: number | null | undefined): string => {
    if (value === null || value === undefined) return '-';
    return new Intl.NumberFormat('en-US').format(value);
};
