import type { CrossplotDataset } from './types';

export function selectedCrossplotIds(datasets: Pick<CrossplotDataset, 'datasetId' | 'wellId'>[]) {
  return {
    wellIds: [...new Set(datasets.map((dataset) => dataset.wellId))],
    datasetIds: datasets.flatMap((dataset) => (dataset.datasetId ? [dataset.datasetId] : [])),
  };
}
