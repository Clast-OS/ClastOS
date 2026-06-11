import { buildHistogramUrl } from './histogramStore.fetchUrl';
import type { HistogramConfig } from './types';

const baseConfig: HistogramConfig = {
  curve: { curveId: 'curve-1', curveName: 'NEU' },
  datasets: [
    { selectionId: 'well:well-1', wellId: 'well-1', wellName: 'Well 1', datasetId: null, datasetName: 'All datasets', color: '#10B981', visible: true },
    { selectionId: 'dataset:dataset-1', wellId: 'well-2', wellName: 'Well 2', datasetId: 'dataset-1', datasetName: 'Logs', color: '#3B82F6', visible: true },
  ],
  filters: [{
    filterId: 'f-1',
    type: 'curve_expression',
    label: 'GR < 50',
    enabled: true,
    logic: 'AND',
    inverted: false,
    color: null,
    expressionCurveName: 'GR',
    conditions: [{ operator: '<', value: 50, logic: 'AND' }],
  }],
  intervalMode: 'zones',
  zoneDatasetName: 'Zonation',
  zoneNames: ['Reservoir'],
  xMin: 0.1,
  xMax: 0.4,
  xLog: true,
  binCount: 24,
  normalize: 'percent',
  groupMode: 'combined',
  renderMode: 'bars',
};

test('buildHistogramUrl keeps mixed well selections from collapsing to one dataset scope', () => {
  const { url, visibleWellIds } = buildHistogramUrl(baseConfig, 8000);
  expect(visibleWellIds).toEqual(['well-1', 'well-2']);
  expect(url).toContain('/histogram/data?');
  expect(url).toContain('well_ids=well-1%2Cwell-2');
  expect(url).toContain('curve=NEU');
  expect(url).not.toContain('dataset_ids=');
  expect(url).toContain('bins=24');
  expect(url).toContain('group_mode=combined');
  expect(url).toContain('normalize=percent');
  expect(url).toContain('zone_dataset_name=Zonation');
  expect(url).toContain('zone_names=Reservoir');
  expect(url).toContain('x_log=true');
  expect(url).toContain('x_min=0.1');
  expect(url).toContain('x_max=0.4');
  expect(url).toContain('filters=');
});
