import { describe, expect, it } from 'vitest';

import type { CrossplotConfig, CrossplotData } from '../types';
import { getPlotCanvasState } from './plotCanvasState';

const chart: CrossplotConfig = {
  chartId: 'chart-1', name: 'Crossplot', datasets: [{ selectionId: 'sel-1', wellId: 'well-1', wellName: 'Well 1', datasetId: null, datasetName: 'All datasets', color: '#fff', visible: true }],
  xCurve: { curveId: 'x', curveName: 'NPHI' }, yCurve: { curveId: 'y', curveName: 'RHOB' }, colorCurve: null, xLog: false, yLog: false, xReversed: false, yReversed: false, xMin: null, xMax: null, yMin: null, yMax: null,
  colorBy: 'well', colorRamp: 'blue_red', colorMin: null, colorMax: null, intervalMode: 'zones', zoneDatasetName: 'Zones', zoneNames: ['Zone 1'], filters: [], groups: [], trendlines: [], pointSize: 3, showXHist: true, showYHist: true, showMineralLines: false, hasY2: false, showCoreData: false, pointShape: 'Circle', filteredOpacity: 15, pointBorderWidth: 0, pointBorderColor: '#000000', gridColor: '#111111', gridWidth: 1, gridType: 'solid', gridLines: 10, lightMode: false,
};

const emptyData: CrossplotData = {
  wells: [], points: [], total_points: 0,
  x_range: { min: 0, max: 1 }, y_range: { min: 0, max: 1 }, c_range: { min: null, max: null },
  ambiguous_matches: [],
};

describe('getPlotCanvasState', () => {
  it('keeps the canvas visible when filtering leaves zero points', () => {
    expect(getPlotCanvasState(chart, emptyData, false)).toEqual({
      noAxes: false, noWells: false, showEmpty: false, waitingForData: false,
    });
  });

  it('shows a setup overlay while chart data has not arrived yet', () => {
    expect(getPlotCanvasState(chart, null, false)).toEqual({
      noAxes: false, noWells: false, showEmpty: true, waitingForData: true,
    });
  });
});
