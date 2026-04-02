import type { CurvePreset } from './curvePreset';

export const CURVE_PRESETS_PETROPHYSICS: CurvePreset[] = [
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
];
