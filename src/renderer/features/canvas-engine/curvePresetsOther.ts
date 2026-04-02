import type { CurvePreset } from './curvePreset';

export const CURVE_PRESETS_OTHER: CurvePreset[] = [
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
