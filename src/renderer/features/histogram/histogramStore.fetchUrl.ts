import { selectedCrossplotIds } from '../crossplot/selectedCrossplotIds';

import type { HistogramConfig } from './types';

export function buildHistogramUrl(config: HistogramConfig, port: number) {
  const visibleDatasets = config.datasets.filter((dataset) => dataset.visible);
  const { datasetIds, wellIds } = selectedCrossplotIds(visibleDatasets);
  const zoneDatasetName = config.intervalMode === 'zones' ? config.zoneDatasetName : null;
  const zoneNames = config.intervalMode === 'zones' ? config.zoneNames : [];
  const params = new URLSearchParams({
    well_ids: wellIds.join(','),
    curve: config.curve?.curveName ?? '',
    bins: String(config.binCount),
    x_log: String(config.xLog),
    group_mode: config.groupMode,
    normalize: config.normalize,
    filters: JSON.stringify(config.filters.filter((filter) => filter.enabled)),
  });
  if (datasetIds.length > 0) params.set('dataset_ids', datasetIds.join(','));
  if (zoneDatasetName) params.set('zone_dataset_name', zoneDatasetName);
  if (zoneNames.length > 0) params.set('zone_names', zoneNames.join(','));
  if (config.xMin !== null) params.set('x_min', String(config.xMin));
  if (config.xMax !== null) params.set('x_max', String(config.xMax));
  return {
    url: `http://127.0.0.1:${port}/histogram/data?${params.toString()}`,
    visibleWellIds: wellIds,
  };
}
