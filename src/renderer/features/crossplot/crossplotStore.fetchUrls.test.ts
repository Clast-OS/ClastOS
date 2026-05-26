import { describe, expect, it } from 'vitest';

import { buildCrossplotUrls } from './crossplotStore.fetchUrls';

describe('buildCrossplotUrls', () => {
  it('includes dataset scope while deduplicating well ids', () => {
    const { dataUrl, visibleWellIds } = buildCrossplotUrls({
      chartId: 'chart-1', name: 'Crossplot', datasets: [
        { selectionId: 'dataset:ds-1', wellId: 'well-1', wellName: 'Well 1', datasetId: 'ds-1', datasetName: 'Raw', color: '#fff', visible: true },
        { selectionId: 'dataset:ds-2', wellId: 'well-1', wellName: 'Well 1', datasetId: 'ds-2', datasetName: 'Processed', color: '#000', visible: true },
      ], xCurve: { curveId: 'x', curveName: 'NEU' }, yCurve: { curveId: 'y', curveName: 'DEN' }, colorCurve: null, xLog: false, yLog: false, xReversed: false, yReversed: false, xMin: null, xMax: null, yMin: null, yMax: null, colorBy: 'well', colorRamp: 'blue_red', colorMin: null, colorMax: null, intervalMode: 'zones', zoneDatasetName: 'Zonation', zoneNames: ['A', 'B'], filters: [], groups: [], trendlines: [], pointSize: 3, showXHist: true, showYHist: true, showMineralLines: false, hasY2: false, showCoreData: false, pointShape: 'Circle', filteredOpacity: 15, pointBorderWidth: 0, pointBorderColor: '#000', gridColor: '#111', gridWidth: 1, gridType: 'solid', gridLines: 10, lightMode: false,
    }, 8000);

    expect(visibleWellIds).toBe('well-1');
    expect(dataUrl).toContain('well_ids=well-1');
    expect(dataUrl).toContain('dataset_ids=ds-1%2Cds-2');
    expect(dataUrl).toContain('x_curve=NEU');
    expect(dataUrl).toContain('y_curve=DEN');
    expect(dataUrl).toContain('zone_dataset_name=Zonation');
    expect(dataUrl).toContain('zone_names=A%2CB');
  });
});
