import type { CurvePreset } from './curvePreset';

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
