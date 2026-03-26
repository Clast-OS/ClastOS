import React from 'react';

export interface DisplayDefaultsResult {
    color_hex: string;
    scale_min: number | null;
    scale_max: number | null;
    scale_type: string;
    scale_reversed: boolean;
    track_width: number;
    overlay_group: string | null;
    display_name: string;
    pwls_property_id: string | null;
    quantity_type: string | null;
    palette: string[];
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

export interface PwlsStatus {
    properties_count: number;
    aliases_count: number;
    display_defaults_count: number;
    last_synced: string | null;
}

export interface WellSummary {
    well_id: string;
    well_name: string;
}

export const formatNumber = (value: number | null | undefined): string => {
    if (value === null || value === undefined) {
        return '-';
    }

    return new Intl.NumberFormat('en-US').format(value);
};

export const formatScaleValue = (value: number | null | undefined): string => {
    if (value === null || value === undefined) {
        return 'auto';
    }

    return Number.isInteger(value) ? value.toString() : value.toString();
};

export const formatScaleRange = (min: number | null | undefined, max: number | null | undefined): string => {
    return `${formatScaleValue(min)} - ${formatScaleValue(max)}`;
};

export const formatDateTime = (value: string | null): string => {
    if (!value) {
        return 'Never';
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        return value;
    }

    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(parsed);
};

export const ColorSwatch: React.FC<{ color: string }> = ({ color }) => (
    <span
        className="inline-block w-6 h-4 rounded-[2px] border border-[#2D3748] align-middle"
        style={{ backgroundColor: color }}
        aria-hidden="true"
    />
);

export const DevPanel: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <div className="bg-[#161B22] border border-[#2D3748] rounded-[6px] p-5 space-y-4">
        <div className="text-sm font-semibold text-white font-inter">{title}</div>
        {children}
    </div>
);
