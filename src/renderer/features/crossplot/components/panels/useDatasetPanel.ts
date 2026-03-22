import { useState } from 'react';

import { useProjectStore } from '../../../../stores/projectStore';
import { useCrossplotStore } from '../../crossplotStore';
import type { CrossplotConfig } from '../../types';

import { DATASET_COLORS } from './datasetColors';

export function useDatasetPanel(activeChartId: string, chart: CrossplotConfig) {
  const { wells } = useProjectStore();
  const { addDataset, removeDataset, toggleDatasetVisibility, updateChart } = useCrossplotStore();
  const [openPaletteWellId, setOpenPaletteWellId] = useState<string | null>(null);
  const activeDatasets = chart.datasets, currentWellIds = new Set(activeDatasets.map((dataset) => dataset.wellId));
  return {
    activeDatasets, availableWells: wells.filter((well) => !currentWellIds.has(well.well_id)), openPaletteWellId, setOpenPaletteWellId, removeDataset, toggleDatasetVisibility, updateChart, wells,
    addWell: (well: { well_id: string; well_name: string }) => {
      addDataset(activeChartId, { wellId: well.well_id, wellName: well.well_name, datasetId: null, datasetName: 'All datasets', color: DATASET_COLORS[activeDatasets.length % DATASET_COLORS.length], visible: true });
      void useCrossplotStore.getState().fetchData(activeChartId);
    },
    recolorDataset: (dataset: { color: string; datasetId: string | null; datasetName: string; visible: boolean; wellId: string; wellName: string }, color: string) => {
      addDataset(activeChartId, { ...dataset, color }); void useCrossplotStore.getState().fetchData(activeChartId); setOpenPaletteWellId(null);
    },
  };
}
