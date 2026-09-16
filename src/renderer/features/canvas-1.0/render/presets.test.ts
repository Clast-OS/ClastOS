import { describe, expect, it } from 'vitest';

import { CURVE_PRESETS, getCurvePreset, getRecommendedPresetId } from './presets';

describe('curve presets', () => {
  it('ships all 7 presets with lineWidth 2', () => {
    expect(CURVE_PRESETS.map((p) => p.id).sort()).toEqual(
      ['caliper', 'density', 'gamma_ray', 'neutron_reversed', 'resistivity_log', 'sonic_reversed', 'sp'].sort(),
    );
    for (const preset of CURVE_PRESETS) {
      expect(preset.updates.lineWidth).toBe(2);
    }
  });

  it('recommends by exact mnemonic only', () => {
    expect(getRecommendedPresetId('GR')).toBe('gamma_ray');
    expect(getRecommendedPresetId('nphi')).toBe('neutron_reversed');
    expect(getRecommendedPresetId('RDEP')).toBe('resistivity_log');
    expect(getRecommendedPresetId('GRX')).toBeNull();
    expect(getRecommendedPresetId('unknown')).toBeNull();
  });

  it('looks presets up by id', () => {
    expect(getCurvePreset('density')?.updates.color).toBe('#F59E0B');
    expect(getCurvePreset('nope')).toBeNull();
  });
});
