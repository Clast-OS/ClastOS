import type { CurvePreset } from './curvePreset';

export const CURVE_PRESETS_RESISTIVITY: CurvePreset[] = [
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
];
