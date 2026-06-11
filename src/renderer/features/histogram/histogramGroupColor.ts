import type { CrossplotDataset } from '../crossplot/types';
import type { HistogramGroup } from './types';

export function resolveHistogramGroupColor(group: HistogramGroup, datasets: CrossplotDataset[]): string {
  if (datasets.length === 0) return group.color_assigned;
  if (group.group_id === 'combined') return datasets[0]?.color ?? group.color_assigned;

  const exactDatasetMatch = datasets.find((dataset) => dataset.wellId === group.well_id && dataset.datasetId === group.dataset_id);
  if (exactDatasetMatch) return exactDatasetMatch.color;

  const wellSelectionMatch = datasets.find((dataset) => dataset.wellId === group.well_id && dataset.datasetId === null);
  if (wellSelectionMatch) return wellSelectionMatch.color;

  const fallbackWellMatch = datasets.find((dataset) => dataset.wellId === group.well_id);
  return fallbackWellMatch?.color ?? group.color_assigned;
}
