import { describe, expect, it } from 'vitest';

import { axisDefaults } from './axisDefaults';

describe('axisDefaults', () => {
  it('applies the reversed neutron porosity defaults on x', () => {
    expect(axisDefaults('x', 'neutron_porosity')).toEqual({ log: false, max: -0.15, min: 0.45, reversed: true });
  });

  it('applies the sonic defaults on both axes', () => {
    expect(axisDefaults('x', 'sonic')).toEqual({ log: false, max: 40, min: 140, reversed: true });
    expect(axisDefaults('y', 'dt')).toEqual({ log: false, max: 40, min: 140, reversed: true });
  });
});
