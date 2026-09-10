import type { CrossplotConfig, CrossplotData } from '../types';

export interface PlotCanvasState {
  noAxes: boolean;
  noWells: boolean;
  showEmpty: boolean;
  waitingForData: boolean;
}

export function getPlotCanvasState(chart: CrossplotConfig | undefined, data: CrossplotData | null, loading: boolean): PlotCanvasState {
  const noWells = !chart || chart.datasets.length === 0;
  const noAxes = !!chart && chart.datasets.length > 0 && (!chart.xCurve || !chart.yCurve);
  const waitingForData = !!chart && !noWells && !noAxes && !loading && !data;
  return { noAxes, noWells, showEmpty: noWells || noAxes || waitingForData, waitingForData };
}
