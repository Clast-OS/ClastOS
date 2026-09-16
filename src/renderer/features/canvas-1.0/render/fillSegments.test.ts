import { describe, expect, it } from 'vitest';

import {
  buildPolySegments,
  buildRefSegments,
  distanceToSegment,
  findNearestDepth,
  interpolateValueAtDepth,
  isInvalidSample,
} from './fillSegments';

describe('buildRefSegments', () => {
  it('keeps a single polygon when the curve stays on one side', () => {
    const pts = [
      { x: 10, y: 0 },
      { x: 20, y: 10 },
      { x: 30, y: 20 },
    ];
    const segs = buildRefSegments(pts, 0);
    expect(segs).toHaveLength(1);
    expect(segs[0]?.positive).toBe(true);
    expect(segs[0]?.pts).toHaveLength(3);
  });

  it('splits at crossings with an interpolated intersection point', () => {
    const pts = [
      { x: 10, y: 0 },
      { x: -10, y: 10 },
    ];
    const segs = buildRefSegments(pts, 0);
    expect(segs).toHaveLength(2);
    expect(segs[0]?.positive).toBe(true);
    expect(segs[0]?.pts[1]).toEqual({ x: 0, y: 5 });
    expect(segs[1]?.positive).toBe(false);
    expect(segs[1]?.pts[0]).toEqual({ x: 0, y: 5 });
  });

  it('drops degenerate single-point segments', () => {
    expect(buildRefSegments([{ x: 5, y: 5 }], 0)).toHaveLength(0);
  });
});

describe('buildPolySegments', () => {
  it('emits one closed pair of edges when primary stays right of target', () => {
    const samples = [
      { xP: 20, xT: 10, y: 0 },
      { xP: 25, xT: 10, y: 10 },
      { xP: 22, xT: 12, y: 20 },
    ];
    const segs = buildPolySegments(samples);
    expect(segs).toHaveLength(1);
    expect(segs[0]?.positive).toBe(true);
    expect(segs[0]?.pts).toHaveLength(3);
    expect(segs[0]?.bSide).toHaveLength(3);
  });

  it('splits into two polygons at a crossover', () => {
    const samples = [
      { xP: 20, xT: 10, y: 0 },
      { xP: 8, xT: 12, y: 10 },
    ];
    const segs = buildPolySegments(samples);
    expect(segs).toHaveLength(2);
    expect(segs[0]?.positive).toBe(true);
    expect(segs[1]?.positive).toBe(false);
    // The crossing point closes the first polygon and opens the second.
    const crossA = segs[0]?.pts[1];
    const crossB = segs[1]?.pts[0];
    expect(crossA?.y).toBeCloseTo(crossB?.y ?? NaN, 5);
    expect(crossA?.x).toBeCloseTo(80 / 7, 5); // interpolated on the primary edge
  });
});

describe('interpolateValueAtDepth', () => {
  const depths = [1000, 1010, 1020];
  const values = [1, null, 3];

  it('returns exact hits and null for invalid samples', () => {
    expect(interpolateValueAtDepth(depths, values, 1000)).toBe(1);
    expect(interpolateValueAtDepth(depths, values, 1010)).toBeNull();
  });

  it('interpolates between valid neighbours', () => {
    // Legacy behavior: interpolation against an invalid neighbour yields null
    // rather than substituting it, so gaps stay open in between-fills.
    expect(interpolateValueAtDepth(depths, values, 1015)).toBeNull();
    expect(interpolateValueAtDepth([1000, 1010], [1, 3], 1005)).toBeCloseTo(2, 6);
  });

  it('returns null outside the depth range', () => {
    expect(interpolateValueAtDepth(depths, values, 999)).toBeNull();
    expect(interpolateValueAtDepth(depths, values, 1021)).toBeNull();
  });

  it('handles descending depth arrays', () => {
    expect(interpolateValueAtDepth([1020, 1010, 1000], [3, 2, 1], 1015)).toBeCloseTo(2.5, 6);
  });
});

describe('findNearestDepth', () => {
  it('finds exact and nearest indices', () => {
    const depths = [1000, 1010, 1020];
    expect(findNearestDepth(depths, 1010)).toBe(1);
    expect(findNearestDepth(depths, 1012)).toBe(1);
    expect(findNearestDepth(depths, 1019)).toBe(2);
    expect(findNearestDepth([], 5)).toBe(-1);
  });
});

describe('distanceToSegment', () => {
  it('measures perpendicular distance', () => {
    expect(distanceToSegment({ x: 5, y: 5 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBe(0);
    expect(distanceToSegment({ x: 5, y: 8 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBeCloseTo(3, 6);
  });

  it('clamps to segment endpoints', () => {
    expect(distanceToSegment({ x: -5, y: 5 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBeCloseTo(5, 6);
  });
});

describe('isInvalidSample', () => {
  it('treats null/NaN and classic sentinels as breaks', () => {
    expect(isInvalidSample(null)).toBe(true);
    expect(isInvalidSample(Number.NaN)).toBe(true);
    expect(isInvalidSample(-9999)).toBe(true);
    expect(isInvalidSample(-999.25)).toBe(true);
    expect(isInvalidSample(42)).toBe(false);
  });
});
