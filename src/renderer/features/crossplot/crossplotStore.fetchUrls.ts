import type { CrossplotConfig } from './types';
import { selectedCrossplotIds } from './selectedCrossplotIds';

export const buildCrossplotUrls = (chart: CrossplotConfig, port: number) => {
  const { datasetIds, wellIds } = selectedCrossplotIds(chart.datasets.filter((dataset) => dataset.visible));
  const visibleWellIds = wellIds.join(',');
  const filters = encodeURIComponent(JSON.stringify(chart.filters.filter((filter) => filter.enabled)));
  let dataUrl = `http://127.0.0.1:${port}/crossplot/data?well_ids=${visibleWellIds}&x_curve=${encodeURIComponent(chart.xCurve?.curveName || '')}&y_curve=${encodeURIComponent(chart.yCurve?.curveName || '')}&filters=${filters}`;
  if (datasetIds.length > 0) dataUrl += `&dataset_ids=${encodeURIComponent(datasetIds.join(','))}`;
  if (chart.colorCurve) dataUrl += `&color_curve=${encodeURIComponent(chart.colorCurve.curveName)}`;
  const mineralUrl = `http://127.0.0.1:${port}/crossplot/mineral-lines?x_curve=${encodeURIComponent(chart.xCurve?.curveName || '')}&y_curve=${encodeURIComponent(chart.yCurve?.curveName || '')}`;
  return { dataUrl, mineralUrl, visibleWellIds };
};
