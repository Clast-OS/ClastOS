import type { CrossplotConfig } from './types';
import { crossplotZoneSelection } from './crossplotZoneSelection';
import { selectedCrossplotIds } from './selectedCrossplotIds';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const buildCrossplotUrls = (chart: CrossplotConfig, port: number) => {
  const { datasetIds, wellIds } = selectedCrossplotIds(chart.datasets.filter((dataset) => dataset.visible));
  const { zoneDatasetName, zoneNames } = crossplotZoneSelection(chart);
  const visibleWellIds = wellIds.join(',');
  const filters = encodeURIComponent(JSON.stringify(chart.filters.filter((filter) => filter.enabled)));
  const xCurve = curveLookupTerm(chart.xCurve);
  const yCurve = curveLookupTerm(chart.yCurve);
  let dataUrl = `http://127.0.0.1:${port}/crossplot/data?well_ids=${visibleWellIds}&x_curve=${encodeURIComponent(xCurve)}&y_curve=${encodeURIComponent(yCurve)}&filters=${filters}`;
  if (datasetIds.length > 0) dataUrl += `&dataset_ids=${encodeURIComponent(datasetIds.join(','))}`;
  if (chart.colorCurve) dataUrl += `&color_curve=${encodeURIComponent(curveLookupTerm(chart.colorCurve))}`;
  if (zoneDatasetName) dataUrl += `&zone_dataset_name=${encodeURIComponent(zoneDatasetName)}`;
  if (zoneNames.length > 0) dataUrl += `&zone_names=${encodeURIComponent(zoneNames.join(','))}`;
  const mineralUrl = `http://127.0.0.1:${port}/crossplot/mineral-lines?x_curve=${encodeURIComponent(xCurve)}&y_curve=${encodeURIComponent(yCurve)}`;
  return { dataUrl, mineralUrl, visibleWellIds };
};

function curveLookupTerm(curve: CrossplotConfig['xCurve']) {
  return curve && UUID_PATTERN.test(curve.curveId) ? curve.curveId : curve?.curveName || '';
}
