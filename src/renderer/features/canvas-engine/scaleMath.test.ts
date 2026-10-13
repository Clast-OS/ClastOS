import { describe, expect, it } from 'vitest';

import {
  logTickRatios,
  resolveScaleEdges,
  scaleRatioToValue,
  scaleValueToRatio,
} from './scaleMath';

describe('resolveScaleEdges', () => {
  it('puts the smaller limit left unless reversed (RHOB)', () => {
    expect(resolveScaleEdges(1.95, 2.95, false)).toEqual({ left: 1.95, right: 2.95 });
  });

  it('puts the larger limit left when reversed (NPHI Bible storage)', () => {
    expect(resolveScaleEdges(0.45, -0.15, true)).toEqual({ left: 0.45, right: -0.15 });
  });

  it('treats limits as an unordered range (mathematical NPHI storage)', () => {
    expect(resolveScaleEdges(-0.15, 0.45, true)).toEqual({ left: 0.45, right: -0.15 });
    expect(resolveScaleEdges(-0.15, 0.45, false)).toEqual({ left: -0.15, right: 0.45 });
  });

  it('mirrors a toggled flag (legacy RHOB + reversed)', () => {
    expect(resolveScaleEdges(1.95, 2.95, true)).toEqual({ left: 2.95, right: 1.95 });
  });

  it('handles sonic DT 140 to 40 reversed', () => {
    expect(resolveScaleEdges(140, 40, true)).toEqual({ left: 140, right: 40 });
  });
});

describe('scaleValueToRatio / scaleRatioToValue round-trip', () => {
  const cases: Array<[number, number, number, 'linear' | 'log', boolean]> = [
    [2.45, 1.95, 2.95, 'linear', false],
    [2.45, 1.95, 2.95, 'linear', true],
    [0.15, 0.45, -0.15, 'linear', true],
    [0.15, -0.15, 0.45, 'linear', true],
    [90, 140, 40, 'linear', true],
    [20, 0.2, 2000, 'log', false],
    [20, 0.2, 2000, 'log', true],
  ];
  for (const [value, min, max, type, reversed] of cases) {
    it(`round-trips ${value} on [${min}, ${max}] ${type} reversed=${reversed}`, () => {
      const ratio = scaleValueToRatio(value, min, max, type, reversed);
      expect(ratio).toBeGreaterThanOrEqual(0);
      expect(ratio).toBeLessThanOrEqual(1);
      expect(scaleRatioToValue(ratio, min, max, type, reversed)).toBeCloseTo(value, 9);
    });
  }

  it('maps header edges to track edges on both canvases', () => {
    // Left edge value -> ratio 0, right edge value -> ratio 1.
    expect(scaleValueToRatio(0.45, 0.45, -0.15, 'linear', true)).toBe(0);
    expect(scaleValueToRatio(-0.15, 0.45, -0.15, 'linear', true)).toBe(1);
    expect(scaleValueToRatio(1.95, 1.95, 2.95, 'linear', false)).toBe(0);
    expect(scaleValueToRatio(2.95, 1.95, 2.95, 'linear', false)).toBe(1);
  });
});

describe('logTickRatios', () => {
  it('covers the 0.2-2000 decades left to right', () => {
    const ticks = logTickRatios(0.2, 2000, false, false);
    expect(ticks.length).toBeGreaterThan(0);
    for (const t of ticks) {
      expect(t).toBeGreaterThan(0);
      expect(t).toBeLessThan(1);
    }
    const sorted = [...ticks].sort((a, b) => a - b);
    expect(ticks).toEqual(sorted);
  });

  it('mirrors exactly when reversed', () => {
    const forward = logTickRatios(0.2, 2000, false, true);
    const reversed = logTickRatios(0.2, 2000, true, true);
    expect(reversed).toEqual(forward.map((v) => 1 - v));
  });

  it('handles descending storage without collapsing', () => {
    const ticks = logTickRatios(2000, 0.2, true, false);
    expect(ticks.length).toBeGreaterThan(0);
  });
});
