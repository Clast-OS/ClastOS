import type { CrossplotDataset } from './types';

export function crossplotDatasetSelectionId(dataset: Pick<CrossplotDataset, 'datasetId' | 'wellId'>) {
  return dataset.datasetId ? `dataset:${dataset.datasetId}` : `well:${dataset.wellId}`;
}
