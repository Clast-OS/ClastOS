import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { applyDatasetPanelSelection } from '../../applyDatasetPanelSelection';
import { buildDatasetPanelRows } from '../../buildDatasetPanelRows';
import { useProjectStore } from '../../../../shared/stores/projectStore';
import { crossplotDatasetSelectionId } from '../../crossplotDatasetSelectionId';
import { DATASET_PALETTE } from '../../datasetPalette';
import { useCrossplotStore } from '../../crossplotStore';
import type { CrossplotConfig, CrossplotDataset } from '../../types';

export function useDatasetPanel(activeChartId: string, chart: CrossplotConfig) {
  const wells = useProjectStore((s) => s.wells ?? []);
  const { addDataset, removeDataset, toggleDatasetVisibility, updateChart } = useCrossplotStore(
    useShallow((s) => ({ addDataset: s.addDataset, removeDataset: s.removeDataset, toggleDatasetVisibility: s.toggleDatasetVisibility, updateChart: s.updateChart })),
  );
  const [openPaletteWellId, setOpenPaletteWellId] = useState<string | null>(null);
  const activeDatasets = chart.datasets;
  const selectedWholeWellIds = new Set(activeDatasets.filter((dataset) => dataset.datasetId === null).map((dataset) => dataset.wellId));
  const selectedDatasetIds = new Set(activeDatasets.flatMap((dataset) => (dataset.datasetId ? [dataset.datasetId] : [])));
  const { datasetRows, matchingDatasetIds, matchingWellIds, wellRows } = buildDatasetPanelRows(wells, chart, selectedWholeWellIds, selectedDatasetIds);

  const addEntry = (entry: { datasetId: string | null; datasetName: string; wellId: string; wellName: string }) => {
    addDataset(activeChartId, { selectionId: crossplotDatasetSelectionId(entry), wellId: entry.wellId, wellName: entry.wellName, datasetId: entry.datasetId, datasetName: entry.datasetName, color: DATASET_PALETTE[activeDatasets.length % DATASET_PALETTE.length], visible: true });
    void useCrossplotStore.getState().fetchData(activeChartId);
  };
  const setForWell = (wellId: string) => {
    const well = wells.find((item) => item.well_id === wellId);
    if (!well) return;
    updateChart(activeChartId, { datasets: useCrossplotStore.getState().charts.find((item) => item.chartId === activeChartId)?.datasets.filter((dataset) => dataset.wellId !== wellId) ?? [] });
    addEntry({ datasetId: null, datasetName: 'All datasets', wellId, wellName: well.well_name });
  };
  const addDatasetId = (datasetId: string) => {
    const match = wells.flatMap((well) => well.datasets.map((dataset) => ({ dataset, well }))).find((entry) => entry.dataset.id === datasetId);
    if (!match) return;
    const datasets = useCrossplotStore.getState().charts.find((item) => item.chartId === activeChartId)?.datasets ?? [];
    const next = datasets.filter((dataset) => !(dataset.datasetId === null && dataset.wellId === match.well.well_id));
    if (next.length !== datasets.length) updateChart(activeChartId, { datasets: next });
    addEntry({ datasetId: match.dataset.id, datasetName: match.dataset.name, wellId: match.well.well_id, wellName: match.well.well_name });
  };

  return {
    activeDatasets,
    addDatasetSelection: addDatasetId,
    addWellSelection: setForWell,
    datasetRows,
    matchingDatasetIds,
    matchingWellIds,
    openPaletteWellId,
    setOpenPaletteWellId,
    removeDataset,
    selectedDatasetIds: [...selectedDatasetIds],
    selectedWellIds: [...selectedWholeWellIds],
    selectMatchingDatasets: () => applyDatasetPanelSelection({ activeChartId, activeDatasets, addDatasetId, kind: 'dataset', nextIds: matchingDatasetIds, removeDataset, setWellId: setForWell, wells }),
    selectMatchingWells: () => applyDatasetPanelSelection({ activeChartId, activeDatasets, addDatasetId, kind: 'well', nextIds: matchingWellIds, removeDataset, setWellId: setForWell, wells }),
    clearDatasets: () => applyDatasetPanelSelection({ activeChartId, activeDatasets, addDatasetId, kind: 'dataset', nextIds: [], removeDataset, setWellId: setForWell, wells }),
    clearWells: () => applyDatasetPanelSelection({ activeChartId, activeDatasets, addDatasetId, kind: 'well', nextIds: [], removeDataset, setWellId: setForWell, wells }),
    toggleDatasetVisibility,
    toggleProjectDataset: (datasetId: string) => activeDatasets.find((dataset) => dataset.datasetId === datasetId) ? void removeDataset(activeChartId, activeDatasets.find((dataset) => dataset.datasetId === datasetId)!.selectionId) : addDatasetId(datasetId),
    toggleWell: (wellId: string) => activeDatasets.find((dataset) => dataset.datasetId === null && dataset.wellId === wellId) ? void removeDataset(activeChartId, activeDatasets.find((dataset) => dataset.datasetId === null && dataset.wellId === wellId)!.selectionId) : setForWell(wellId),
    wellRows,
    recolorDataset: (dataset: CrossplotDataset, color: string) => {
      addDataset(activeChartId, { ...dataset, color });
      void useCrossplotStore.getState().fetchData(activeChartId);
      setOpenPaletteWellId(null);
    },
  };
}
