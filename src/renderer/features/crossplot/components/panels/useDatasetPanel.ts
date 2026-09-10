import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { buildDatasetPanelRows } from '../../buildDatasetPanelRows';
import { useProjectStore } from '../../../../shared/stores/projectStore';
import { crossplotDatasetSelectionId } from '../../crossplotDatasetSelectionId';
import { useCrossplotStore } from '../../crossplotStore';
import { resolveCrossplotWellColor } from '../../resolveCrossplotWellColor';
import type { CrossplotConfig, CrossplotDataset } from '../../types';

export function useDatasetPanel(activeChartId: string | null, chart: CrossplotConfig | null) {
  const wells = useProjectStore((s) => s.wells ?? []);
  const { addDataset, removeDataset, updateChart } = useCrossplotStore(
    useShallow((s) => ({ addDataset: s.addDataset, removeDataset: s.removeDataset, updateChart: s.updateChart })),
  );
  const [openPaletteWellId, setOpenPaletteWellId] = useState<string | null>(null);
  const isReady = activeChartId !== null && chart !== null;
  const activeDatasets = chart?.datasets ?? [];
  const selectedWholeWellIds = new Set(activeDatasets.filter((dataset) => dataset.datasetId === null).map((dataset) => dataset.wellId));
  const selectedDatasetIds = new Set(activeDatasets.flatMap((dataset) => (dataset.datasetId ? [dataset.datasetId] : [])));
  const { datasetRows, matchingDatasetIds, matchingWellIds, wellRows } = chart
    ? buildDatasetPanelRows(wells, chart, selectedWholeWellIds, selectedDatasetIds)
    : { datasetRows: [], matchingDatasetIds: [], matchingWellIds: [], wellRows: [] };
  const datasetRowsById = new Map(datasetRows.map((row) => [row.id, row]));
  const activeSelectionsByWell = new Map(activeDatasets.map((dataset) => [dataset.wellId, dataset]));
  const currentDatasets = () => isReady
    ? useCrossplotStore.getState().charts.find((item) => item.chartId === activeChartId)?.datasets ?? []
    : [];
  const datasetSelectionsByName = activeDatasets.filter((dataset) => dataset.datasetId !== null).reduce((map, dataset) => {
    const items = map.get(dataset.datasetName) ?? [];
    items.push(dataset);
    map.set(dataset.datasetName, items);
    return map;
  }, new Map<string, CrossplotDataset[]>());
  const selectedDatasetRowIds = [...datasetSelectionsByName.keys()];

  const addEntry = (entry: { datasetId: string | null; datasetName: string; wellId: string; wellName: string }) => {
    if (!isReady) return;
    const chartId = activeChartId;
    addDataset(chartId, { selectionId: crossplotDatasetSelectionId(entry), wellId: entry.wellId, wellName: entry.wellName, datasetId: entry.datasetId, datasetName: entry.datasetName, color: resolveCrossplotWellColor(currentDatasets(), entry.wellId), visible: true });
    void useCrossplotStore.getState().fetchData(chartId);
  };
  const setForWell = (wellId: string) => {
    if (!isReady) return;
    const chartId = activeChartId;
    const well = wells.find((item) => item.well_id === wellId);
    if (!well) return;
    updateChart(chartId, { datasets: useCrossplotStore.getState().charts.find((item) => item.chartId === chartId)?.datasets.filter((dataset) => dataset.wellId !== wellId) ?? [] });
    addEntry({ datasetId: null, datasetName: 'All datasets', wellId, wellName: well.well_name });
  };
  const addDatasetId = (datasetId: string) => {
    if (!isReady) return;
    const chartId = activeChartId;
    const match = wells.flatMap((well) => well.datasets.map((dataset) => ({ dataset, well }))).find((entry) => entry.dataset.id === datasetId);
    if (!match) return;
    const datasets = currentDatasets();
    const next = datasets.filter((dataset) => !(dataset.datasetId === null && dataset.wellId === match.well.well_id));
    if (next.length !== datasets.length) updateChart(chartId, { datasets: next });
    addEntry({ datasetId: match.dataset.id, datasetName: match.dataset.name, wellId: match.well.well_id, wellName: match.well.well_name });
  };
  const replaceDatasetRows = (nextIds: string[]) => {
    if (!isReady) return;
    const chartId = activeChartId;
    activeDatasets.filter((dataset) => dataset.datasetId !== null && !nextIds.includes(dataset.datasetName)).forEach((dataset) => removeDataset(chartId, dataset.selectionId));
    nextIds.filter((name) => !datasetSelectionsByName.has(name)).forEach((name) => datasetRowsById.get(name)?.datasetIds.forEach(addDatasetId));
  };
  const replaceWellRows = (nextIds: string[]) => {
    if (!isReady) return;
    const chartId = activeChartId;
    activeDatasets.filter((dataset) => dataset.datasetId === null && !nextIds.includes(dataset.wellId)).forEach((dataset) => removeDataset(chartId, dataset.selectionId));
    nextIds.filter((wellId) => !activeSelectionsByWell.has(wellId)).forEach(setForWell);
  };

  return {
    activeDatasets,
    addDatasetSelection: addDatasetId,
    addWellSelection: setForWell,
    datasetRows: datasetRows.map((row) => ({ ...row, meta: datasetSelectionsByName.has(row.id) ? datasetSelectionsByName.get(row.id)!.map((dataset) => dataset.wellName).join(', ') : row.meta })),
    datasetSelectionsByName,
    isReady,
    matchingDatasetIds,
    matchingWellIds,
    openPaletteWellId,
    setOpenPaletteWellId,
    removeDataset,
    selectedDatasetIds: selectedDatasetRowIds,
    selectedWellIds: [...selectedWholeWellIds],
    selectMatchingDatasets: () => replaceDatasetRows(matchingDatasetIds),
    selectMatchingWells: () => replaceWellRows(matchingWellIds),
    clearDatasets: () => replaceDatasetRows([]),
    clearWells: () => replaceWellRows([]),
    toggleProjectDataset: (name: string) => {
      if (!isReady) return;
      const selections = datasetSelectionsByName.get(name);
      if (selections) {
        selections.forEach((dataset) => removeDataset(activeChartId, dataset.selectionId));
        return;
      }
      datasetRowsById.get(name)?.datasetIds.forEach(addDatasetId);
    },
    toggleWell: (wellId: string) => {
      if (!isReady) return;
      const activeDataset = activeDatasets.find((dataset) => dataset.datasetId === null && dataset.wellId === wellId);
      if (activeDataset) {
        removeDataset(activeChartId, activeDataset.selectionId);
        return;
      }
      setForWell(wellId);
    },
    wellRows,
    activeSelectionsByWell,
    recolorWell: (dataset: CrossplotDataset, color: string) => {
      if (!isReady) return;
      activeDatasets.filter((item) => item.wellId === dataset.wellId).forEach((item) => addDataset(activeChartId, { ...item, color }));
      setOpenPaletteWellId(null);
    },
  };
}
