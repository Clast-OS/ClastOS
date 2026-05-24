import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { useProjectStore } from '../../../../shared/stores/projectStore';
import { crossplotDatasetSelectionId } from '../../crossplotDatasetSelectionId';
import { DATASET_PALETTE } from '../../datasetPalette';
import { useCrossplotStore } from '../../crossplotStore';
import type { CrossplotConfig } from '../../types';

export function useDatasetPanel(activeChartId: string, chart: CrossplotConfig) {
  const wells = useProjectStore((s) => s.wells);
  const { addDataset, removeDataset, toggleDatasetVisibility } = useCrossplotStore(
    useShallow((s) => ({
      addDataset: s.addDataset,
      removeDataset: s.removeDataset,
      toggleDatasetVisibility: s.toggleDatasetVisibility,
    })),
  );
  const [openPaletteWellId, setOpenPaletteWellId] = useState<string | null>(null);
  const activeDatasets = chart.datasets;
  const selectedDatasetIds = new Set(activeDatasets.flatMap((dataset) => (dataset.datasetId ? [dataset.datasetId] : [])));
  const selectedWholeWellIds = new Set(activeDatasets.filter((dataset) => dataset.datasetId === null).map((dataset) => dataset.wellId));
  const selectedWellIds = new Set(activeDatasets.map((dataset) => dataset.wellId));

  const addEntry = (entry: { datasetId: string | null; datasetName: string; wellId: string; wellName: string }) => {
    addDataset(activeChartId, {
      selectionId: crossplotDatasetSelectionId(entry),
      wellId: entry.wellId,
      wellName: entry.wellName,
      datasetId: entry.datasetId,
      datasetName: entry.datasetName,
      color: DATASET_PALETTE[activeDatasets.length % DATASET_PALETTE.length],
      visible: true,
    });
    void useCrossplotStore.getState().fetchData(activeChartId);
  };

  return {
    activeDatasets,
    availableDatasets: wells.flatMap((well) => well.datasets
      .filter((dataset) => !selectedWholeWellIds.has(well.well_id) && !selectedDatasetIds.has(dataset.id))
      .map((dataset) => ({ datasetId: dataset.id, datasetName: dataset.name, wellId: well.well_id, wellName: well.well_name }))),
    availableWells: wells.filter((well) => !selectedWellIds.has(well.well_id)),
    openPaletteWellId,
    setOpenPaletteWellId,
    removeDataset,
    toggleDatasetVisibility,
    wells,
    addWell: (well: { well_id: string; well_name: string }) => {
      addEntry({ datasetId: null, datasetName: 'All datasets', wellId: well.well_id, wellName: well.well_name });
    },
    addProjectDataset: (datasetId: string) => {
      const match = wells.flatMap((well) => well.datasets.map((dataset) => ({ dataset, well }))).find((entry) => entry.dataset.id === datasetId);
      if (!match) return;
      addEntry({ datasetId: match.dataset.id, datasetName: match.dataset.name, wellId: match.well.well_id, wellName: match.well.well_name });
    },
    recolorDataset: (
      dataset: {
        color: string;
        selectionId: string;
        datasetId: string | null;
        datasetName: string;
        visible: boolean;
        wellId: string;
        wellName: string;
      },
      color: string,
    ) => {
      addDataset(activeChartId, { ...dataset, color });
      void useCrossplotStore.getState().fetchData(activeChartId);
      setOpenPaletteWellId(null);
    },
  };
}
