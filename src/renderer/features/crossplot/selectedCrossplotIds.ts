import type { CrossplotDataset } from './types';

export function selectedCrossplotIds(datasets: Pick<CrossplotDataset, 'datasetId' | 'wellId'>[]) {
  const hasWellSelections = datasets.some((dataset) => dataset.datasetId == null);
  return {
    wellIds: [...new Set(datasets.map((dataset) => dataset.wellId))],
    datasetIds: hasWellSelections
      ? []
      : datasets.flatMap((dataset) => (dataset.datasetId ? [dataset.datasetId] : [])),
  };
}
