import type { CrossplotConfig } from './types';

const WELL_PALETTE = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4', '#EC4899', '#84CC16'];

const createChartId = () => {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  return cryptoRef?.randomUUID ? cryptoRef.randomUUID() : `chart_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

const createDefaultChart = (name: string): CrossplotConfig => ({
  chartId: createChartId(), name, datasets: [], xCurve: null, yCurve: null, colorCurve: null,
  xLog: false, yLog: false, xReversed: false, yReversed: false, xMin: null, xMax: null,
  yMin: null, yMax: null, colorBy: 'well', colorRamp: 'blue_red', colorMin: null, colorMax: null,
  filters: [], groups: [], trendlines: [], pointSize: 3, showXHist: true, showYHist: true,
  showMineralLines: false, hasY2: false, showCoreData: false, pointShape: 'Circle',
  filteredOpacity: 15, pointBorderWidth: 0, pointBorderColor: '#000000', gridColor: '#334155',
  gridWidth: 1, gridType: 'solid', gridLines: 10, lightMode: false,
});

export const CROSSPLOT_STORE_DEFAULTS = { createChartId, createDefaultChart, wellPalette: WELL_PALETTE };
