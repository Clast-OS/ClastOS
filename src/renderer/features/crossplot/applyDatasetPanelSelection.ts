import type { Well } from '../project-browser/types';
import type { CrossplotDataset } from './types';

interface Params {
  activeChartId: string;
  activeDatasets: CrossplotDataset[];
  addDatasetId: (datasetId: string) => void;
  kind: 'dataset' | 'well';
  nextIds: string[];
  removeDataset: (chartId: string, selectionId: string) => void;
  setWellId: (wellId: string) => void;
  wells: Well[];
}

export function applyDatasetPanelSelection(params: Params) {
  if (params.kind === 'dataset') {
    params.activeDatasets
      .filter((dataset) => dataset.datasetId && !params.nextIds.includes(dataset.datasetId))
      .forEach((dataset) => params.removeDataset(params.activeChartId, dataset.selectionId));
    params.nextIds
      .filter((datasetId) => !params.activeDatasets.some((dataset) => dataset.datasetId === datasetId))
      .forEach(params.addDatasetId);
    return;
  }
  params.activeDatasets
    .filter((dataset) => dataset.datasetId === null && !params.nextIds.includes(dataset.wellId))
    .forEach((dataset) => params.removeDataset(params.activeChartId, dataset.selectionId));
  params.nextIds
    .filter((wellId) => !params.activeDatasets.some((dataset) => dataset.datasetId === null && dataset.wellId === wellId))
    .forEach(params.setWellId);
}
