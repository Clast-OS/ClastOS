/**
 * Curve display presets owned by Canvas_1.0. Values intentionally match the
 * classic canvas presets (checklist R-8) so the same mnemonic looks the same
 * in both engines. Mnemonic map included.
 */
import type { CurveOnTrack } from '../types';

export interface CurvePreset {
  id: string;
  label: string;
  updates: Partial<CurveOnTrack>;
}

type ScaleType = 'linear' | 'log';

function preset(
  id: string,
  label: string,
  color: string,
  scaleMin: number,
  scaleMax: number,
  scaleType: ScaleType,
  scaleReversed: boolean,
): CurvePreset {
  return {
    id,
    label,
    updates: { color, scaleMin, scaleMax, scaleType, scaleReversed, lineWidth: 2 },
  };
}

export const CURVE_PRESETS: CurvePreset[] = [
  preset('gamma_ray', 'Gamma Ray', '#10B981', 0, 150, 'linear', false),
  preset('density', 'Density', '#F59E0B', 1.95, 2.95, 'linear', false),
  preset('neutron_reversed', 'Neutron (rev)', '#3B82F6', 0.45, -0.15, 'linear', true),
  preset('resistivity_log', 'Resistivity (log)', '#EF4444', 0.2, 2000, 'log', false),
  preset('sonic_reversed', 'Sonic (rev)', '#8B5CF6', 140, 40, 'linear', true),
  preset('sp', 'SP', '#06B6D4', -100, 50, 'linear', false),
  preset('caliper', 'Caliper', '#94A3B8', 6, 16, 'linear', false),
];

export function getCurvePreset(id: string): CurvePreset | null {
  return CURVE_PRESETS.find((p) => p.id === id) ?? null;
}

const MNEMONIC_PRESET: Array<{ preset: string; names: string[] }> = [
  { preset: 'gamma_ray', names: ['GR', 'GRC', 'GRD', 'CGR', 'SGR', 'HSGR'] },
  { preset: 'density', names: ['RHOB', 'RHOZ', 'DEN', 'ZDEN', 'BDCF'] },
  { preset: 'neutron_reversed', names: ['NPHI', 'TNPH', 'NEU', 'PHIN', 'CNCF'] },
  {
    preset: 'resistivity_log',
    names: ['RDEP', 'RT', 'LLD', 'ILD', 'AT90', 'RMED', 'RSHA', 'ILM', 'LLS', 'SFL', 'AT60', 'AT30'],
  },
  { preset: 'sonic_reversed', names: ['AC', 'DT', 'DTC', 'DTCO', 'DTS', 'DTSM'] },
  { preset: 'sp', names: ['SP'] },
  { preset: 'caliper', names: ['CALI', 'CAL', 'C1', 'C2'] },
];

export function getRecommendedPresetId(curveName: string): string | null {
  const upper = curveName.trim().toUpperCase();
  for (const entry of MNEMONIC_PRESET) {
    if (entry.names.includes(upper)) return entry.preset;
  }
  return null;
}
