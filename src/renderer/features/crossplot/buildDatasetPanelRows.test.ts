import { describe, expect, it } from 'vitest';

import { buildDatasetPanelRows } from './buildDatasetPanelRows';
import type { CrossplotConfig } from './types';

describe('buildDatasetPanelRows', () => {
  it('marks only wells and datasets with the selected curves as matching', () => {
    const wells = [
      { well_id: 'w1', well_name: 'Well 1', datasets: [{ id: 'd1', name: 'Raw LAS', dataset_type: 'raw', curves: [{ curve_id: 'c1', name: 'GR', curve_type: 'raw' }, { curve_id: 'c2', name: 'DEN', curve_type: 'raw' }] }, { id: 'd2', name: 'Core', dataset_type: 'core', curves: [{ curve_id: 'c3', name: 'DEN', curve_type: 'raw' }] }] },
      { well_id: 'w2', well_name: 'Well 2', datasets: [{ id: 'd3', name: 'Raw LAS', dataset_type: 'raw', curves: [{ curve_id: 'c4', name: 'NPHI', curve_type: 'raw' }] }] },
    ];
    const chart = { xCurve: { curveId: 'x', curveName: 'GR' }, yCurve: { curveId: 'y', curveName: 'DEN' }, colorBy: 'well', colorCurve: null } as CrossplotConfig;
    const rows = buildDatasetPanelRows(wells as never, chart, new Set<string>(), new Set<string>());

    expect(rows.matchingWellIds).toEqual(['w1']);
    expect(rows.matchingDatasetIds).toEqual(['Raw LAS']);
    expect(rows.datasetRows.map((row) => row.id)).toEqual(['Raw LAS', 'Core']);
  });

  it('stays empty until an axis curve is selected', () => {
    const wells = [{ well_id: 'w1', well_name: 'Well 1', datasets: [{ id: 'd1', name: 'Raw LAS', dataset_type: 'raw', curves: [{ curve_id: 'c1', name: 'GR', curve_type: 'raw' }] }] }];
    const chart = { xCurve: null, yCurve: null, colorBy: 'well', colorCurve: null } as CrossplotConfig;
    const rows = buildDatasetPanelRows(wells as never, chart, new Set<string>(), new Set<string>());

    expect(rows.matchingWellIds).toEqual([]);
    expect(rows.matchingDatasetIds).toEqual([]);
    expect(rows.wellRows).toEqual([]);
    expect(rows.datasetRows).toEqual([]);
  });
});
