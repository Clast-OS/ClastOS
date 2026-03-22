import type { CrossplotConfig } from './types';

export const buildCrossplotUrls = (chart: CrossplotConfig, port: number) => {
  const visibleWellIds = chart.datasets.filter((dataset) => dataset.visible).map((dataset) => dataset.wellId).join(',');
  const filters = encodeURIComponent(JSON.stringify(chart.filters.filter((filter) => filter.enabled)));
  let dataUrl = `http://127.0.0.1:${port}/crossplot/data?well_ids=${visibleWellIds}&x_curve=${encodeURIComponent(chart.xCurve?.curveId || '')}&y_curve=${encodeURIComponent(chart.yCurve?.curveId || '')}&filters=${filters}`;
  if (chart.colorCurve) dataUrl += `&color_curve=${encodeURIComponent(chart.colorCurve.curveId)}`;
  const mineralUrl = `http://127.0.0.1:${port}/crossplot/mineral-lines?x_curve=${encodeURIComponent(chart.xCurve?.curveId || '')}&y_curve=${encodeURIComponent(chart.yCurve?.curveId || '')}`;
  return { dataUrl, mineralUrl, visibleWellIds };
};
