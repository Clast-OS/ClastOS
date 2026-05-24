import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { useProjectStore } from '../../../../shared/stores/projectStore';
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
  const currentWellIds = new Set(activeDatasets.map((dataset) => dataset.wellId));

  return {
    activeDatasets,
    availableWells: wells.filter((well) => !currentWellIds.has(well.well_id)),
    openPaletteWellId,
    setOpenPaletteWellId,
    removeDataset,
    toggleDatasetVisibility,
    wells,
    addWell: (well: { well_id: string; well_name: string }) => {
      addDataset(activeChartId, {
        wellId: well.well_id,
        wellName: well.well_name,
        datasetId: null,
        datasetName: 'All datasets',
        color: DATASET_PALETTE[activeDatasets.length % DATASET_PALETTE.length],
        visible: true,
      });
      void useCrossplotStore.getState().fetchData(activeChartId);
    },
    recolorDataset: (
      dataset: {
        color: string;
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
