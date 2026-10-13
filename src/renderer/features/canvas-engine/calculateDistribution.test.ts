import { describe, expect, it, vi } from 'vitest';

import { calculateDistribution } from './calculateDistribution';

const datasets = [{ wellId: 'w1', visible: true }];

describe('calculateDistribution', () => {
  it('counts visible points on ascending axes', () => {
    const onChange = vi.fn();
    calculateDistribution(
      [
        { well_id: 'w1', dataset_id: null, depth: 1, x: 1, y: 1, c: null, passes_filters: true, matched_filters: [] },
        { well_id: 'w1', dataset_id: null, depth: 2, x: 5, y: 5, c: null, passes_filters: true, matched_filters: [] },
      ],
      { xMin: 0, xMax: 2, yMin: 0, yMax: 2 },
      { datasets },
      onChange,
    );
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ visible: 1, filtered: 0 }),
    );
  });

  it('counts visible points on intentionally inverted NPHI axes', () => {
    // NPHI viewports are stored inverted (0.45 -> -0.15); without range
    // normalization every point reads as out of range and visible stays 0.
    const onChange = vi.fn();
    calculateDistribution(
      [
        { well_id: 'w1', dataset_id: null, depth: 1, x: 0.3, y: 2, c: null, passes_filters: true, matched_filters: [] },
        { well_id: 'w1', dataset_id: null, depth: 2, x: 0.5, y: 2, c: null, passes_filters: true, matched_filters: [] },
        { well_id: 'w1', dataset_id: null, depth: 3, x: 0.1, y: 2, c: null, passes_filters: false, matched_filters: [] },
      ],
      { xMin: 0.45, xMax: -0.15, yMin: 1.5, yMax: 3 },
      { datasets },
      onChange,
    );
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ visible: 1, filtered: 1 }),
    );
  });

  it('counts visible points on an inverted sonic y axis', () => {
    const onChange = vi.fn();
    calculateDistribution(
      [
        { well_id: 'w1', dataset_id: null, depth: 1, x: 1, y: 100, c: null, passes_filters: true, matched_filters: [] },
        { well_id: 'w1', dataset_id: null, depth: 2, x: 1, y: 200, c: null, passes_filters: true, matched_filters: [] },
      ],
      { xMin: 0, xMax: 2, yMin: 140, yMax: 40 },
      { datasets },
      onChange,
    );
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ visible: 1, filtered: 0 }),
    );
  });
});
