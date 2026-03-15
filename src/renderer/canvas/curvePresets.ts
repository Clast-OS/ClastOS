import type { CurveOnTrack } from './models';

export type CurvePresetId =
    | 'gamma_ray'
    | 'density'
    | 'neutron_reversed'
    | 'resistivity_log'
    | 'sonic_reversed'
    | 'sp'
    | 'caliper';

export interface CurvePreset {
    id: CurvePresetId;
    label: string;
    updates: Partial<CurveOnTrack>;
}

export const CURVE_PRESETS: CurvePreset[] = [
    {
        id: 'gamma_ray',
        label: 'Gamma Ray',
        updates: {
            color: '#10B981',
            scaleMin: 0,
            scaleMax: 150,
            scaleType: 'linear',
            scaleReversed: false,
            lineWidth: 2,
        },
    },
    {
        id: 'density',
        label: 'Density',
        updates: {
            color: '#F59E0B',
            scaleMin: 1.95,
            scaleMax: 2.95,
            scaleType: 'linear',
            scaleReversed: false,
            lineWidth: 2,
        },
    },
    {
        id: 'neutron_reversed',
        label: 'Neutron',
        updates: {
            color: '#3B82F6',
            scaleMin: 0.45,
            scaleMax: -0.15,
            scaleType: 'linear',
            scaleReversed: true,
            lineWidth: 2,
        },
    },
    {
        id: 'resistivity_log',
        label: 'Resistivity',
        updates: {
            color: '#EF4444',
            scaleMin: 0.2,
            scaleMax: 2000,
            scaleType: 'log',
            scaleReversed: false,
            lineWidth: 2,
        },
    },
    {
        id: 'sonic_reversed',
        label: 'Sonic DT',
        updates: {
            color: '#8B5CF6',
            scaleMin: 140,
            scaleMax: 40,
            scaleType: 'linear',
            scaleReversed: true,
            lineWidth: 2,
        },
    },
    {
        id: 'sp',
        label: 'SP',
        updates: {
            color: '#06B6D4',
            scaleMin: -100,
            scaleMax: 50,
            scaleType: 'linear',
            scaleReversed: false,
            lineWidth: 2,
        },
    },
    {
        id: 'caliper',
        label: 'Caliper',
        updates: {
            color: '#94A3B8',
            scaleMin: 6,
            scaleMax: 16,
            scaleType: 'linear',
            scaleReversed: false,
            lineWidth: 2,
        },
    },
];

export const getRecommendedCurvePresetId = (curveName: string): CurvePresetId | null => {
    const normalized = curveName.trim().toUpperCase();
    if (['GR', 'GRC', 'GRD', 'CGR', 'SGR', 'HSGR'].includes(normalized)) {
        return 'gamma_ray';
    }
    if (['RHOB', 'RHOZ', 'DEN', 'ZDEN', 'BDCF'].includes(normalized)) {
        return 'density';
    }
    if (['NPHI', 'TNPH', 'NEU', 'PHIN', 'CNCF'].includes(normalized)) {
        return 'neutron_reversed';
    }
    if (['RDEP', 'RT', 'LLD', 'ILD', 'AT90', 'RMED', 'RSHA', 'ILM', 'LLS', 'SFL', 'AT60', 'AT30'].includes(normalized)) {
        return 'resistivity_log';
    }
    if (['AC', 'DT', 'DTC', 'DTCO', 'DTS', 'DTSM'].includes(normalized)) {
        return 'sonic_reversed';
    }
    if (normalized === 'SP') {
        return 'sp';
    }
    if (['CALI', 'CAL', 'C1', 'C2'].includes(normalized)) {
        return 'caliper';
    }
    return null;
};

export const getCurvePreset = (presetId: CurvePresetId): CurvePreset | null => {
    return CURVE_PRESETS.find((preset) => preset.id === presetId) ?? null;
};
