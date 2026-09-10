import { describe, expect, it } from 'vitest';

import { buildDatasetPanelRows } from './buildDatasetPanelRows';
import type { CrossplotConfig } from './types';

const chart = { xCurve: { curveId: 'x', curveName: 'DT' }, yCurve: { curveId: 'y', curveName: 'RHOB' }, colorBy: 'well', colorCurve: null } as CrossplotConfig;
const wells = [
  { well_id: 'w1', well_name: 'CRAIGs', datasets: [{ id: 'd1', name: 'Raw LAS', dataset_type: 'raw', curves: [{ curve_id: 'c1', name: 'DT', curve_type: 'raw' }, { curve_id: 'c2', name: 'RHOB', curve_type: 'raw' }] }] },
  { well_id: 'w2', well_name: 'L05-07', datasets: [{ id: 'd2', name: 'Raw LAS', dataset_type: 'raw', curves: [{ curve_id: 'c3', name: 'DT', curve_type: 'raw' }, { curve_id: 'c4', name: 'RHOB', curve_type: 'raw' }] }, { id: 'd3', name: 'Core', dataset_type: 'core', curves: [{ curve_id: 'c5', name: 'DT', curve_type: 'raw' }] }] },
] as const;

describe('buildDatasetPanelRows cross-filtering', () => {
  it('narrows available wells to the selected matching datasets', () => {
    const rows = buildDatasetPanelRows(wells as never, chart, new Set<string>(), new Set<string>(['d2']));
    expect(rows.matchingWellIds).toEqual(['w2']);
    expect(rows.matchingDatasetIds).toEqual(['Raw LAS']);
  });

  it('narrows available datasets to the selected matching wells', () => {
    const rows = buildDatasetPanelRows(wells as never, chart, new Set<string>(['w2']), new Set<string>());
    expect(rows.matchingWellIds).toEqual(['w1', 'w2']);
    expect(rows.matchingDatasetIds).toEqual(['Raw LAS']);
    expect(rows.datasetRows.map((row) => row.id)).toEqual(['Raw LAS', 'Core']);
  });
});
