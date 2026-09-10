import { DATASET_PALETTE } from './datasetPalette';
import type { CrossplotConfig } from './types';

const WELL_PALETTE = DATASET_PALETTE.slice(0, 8);

const createChartId = () => {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  return cryptoRef?.randomUUID ? cryptoRef.randomUUID() : `chart_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

const createDefaultChart = (name: string): CrossplotConfig => ({
  chartId: createChartId(), name, datasets: [], xCurve: null, yCurve: null, colorCurve: null,
  xLog: false, yLog: false, xReversed: false, yReversed: false, xMin: null, xMax: null,
  yMin: null, yMax: null, colorBy: 'well', colorRamp: 'blue_red', colorMin: null, colorMax: null,
  intervalMode: 'full', zoneDatasetName: null, zoneNames: [],
  filters: [], groups: [], trendlines: [], pointSize: 3, showXHist: true, showYHist: true,
  showMineralLines: false, hasY2: false, showCoreData: false, pointShape: 'Circle',
  filteredOpacity: 15, pointBorderWidth: 0, pointBorderColor: '#000000', gridColor: 'var(--color-scrollbar-thumb)',
  gridWidth: 1, gridType: 'solid', gridLines: 10, lightMode: false,
});

export const CROSSPLOT_STORE_DEFAULTS = { createChartId, createDefaultChart, wellPalette: WELL_PALETTE };
