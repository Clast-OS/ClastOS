import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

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
  const [openPaletteSelectionId, setOpenPaletteSelectionId] = useState<string | null>(null);
  const activeDatasets = chart.datasets;
  const selectedWholeWellIds = new Set(activeDatasets.filter((dataset) => dataset.datasetId === null).map((dataset) => dataset.wellId));
  const selectedDatasetIds = new Set(activeDatasets.flatMap((dataset) => (dataset.datasetId ? [dataset.datasetId] : [])));
  const { datasetRows, matchingDatasetIds, matchingWellIds, wellRows } = buildDatasetPanelRows(wells, chart, selectedWholeWellIds, selectedDatasetIds);
  const datasetRowsById = new Map(datasetRows.map((row) => [row.id, row]));
  const wholeWellSelections = new Map(activeDatasets.filter((dataset) => dataset.datasetId === null).map((dataset) => [dataset.wellId, dataset]));
  const datasetSelectionsByName = activeDatasets.filter((dataset) => dataset.datasetId !== null).reduce((map, dataset) => {
    const items = map.get(dataset.datasetName) ?? [];
    items.push(dataset);
    map.set(dataset.datasetName, items);
    return map;
  }, new Map<string, CrossplotDataset[]>());
  const selectedDatasetRowIds = [...datasetSelectionsByName.keys()];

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
  const replaceDatasetRows = (nextIds: string[]) => {
    activeDatasets.filter((dataset) => dataset.datasetId !== null && !nextIds.includes(dataset.datasetName)).forEach((dataset) => removeDataset(activeChartId, dataset.selectionId));
    nextIds.filter((name) => !datasetSelectionsByName.has(name)).forEach((name) => datasetRowsById.get(name)?.datasetIds.forEach(addDatasetId));
  };
  const replaceWellRows = (nextIds: string[]) => {
    activeDatasets.filter((dataset) => dataset.datasetId === null && !nextIds.includes(dataset.wellId)).forEach((dataset) => removeDataset(activeChartId, dataset.selectionId));
    nextIds.filter((wellId) => !wholeWellSelections.has(wellId)).forEach(setForWell);
  };

  return {
    activeDatasets,
    addDatasetSelection: addDatasetId,
    addWellSelection: setForWell,
    datasetRows: datasetRows.map((row) => ({ ...row, meta: datasetSelectionsByName.has(row.id) ? datasetSelectionsByName.get(row.id)!.map((dataset) => dataset.wellName).join(', ') : row.meta })),
    datasetSelectionsByName,
    matchingDatasetIds,
    matchingWellIds,
    openPaletteSelectionId,
    setOpenPaletteSelectionId,
    removeDataset,
    selectedDatasetIds: selectedDatasetRowIds,
    selectedWellIds: [...selectedWholeWellIds],
    selectMatchingDatasets: () => replaceDatasetRows(matchingDatasetIds),
    selectMatchingWells: () => replaceWellRows(matchingWellIds),
    clearDatasets: () => replaceDatasetRows([]),
    clearWells: () => replaceWellRows([]),
    toggleDatasetVisibility,
    toggleProjectDataset: (name: string) => datasetSelectionsByName.has(name) ? datasetSelectionsByName.get(name)!.forEach((dataset) => removeDataset(activeChartId, dataset.selectionId)) : datasetRowsById.get(name)?.datasetIds.forEach(addDatasetId),
    toggleWell: (wellId: string) => activeDatasets.find((dataset) => dataset.datasetId === null && dataset.wellId === wellId) ? void removeDataset(activeChartId, activeDatasets.find((dataset) => dataset.datasetId === null && dataset.wellId === wellId)!.selectionId) : setForWell(wellId),
    wellRows,
    wholeWellSelections,
    recolorDataset: (dataset: CrossplotDataset, color: string) => {
      addDataset(activeChartId, { ...dataset, color });
      void useCrossplotStore.getState().fetchData(activeChartId);
      setOpenPaletteSelectionId(null);
    },
  };
}
