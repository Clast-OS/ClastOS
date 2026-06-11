import { useMemo, useState } from 'react';

import { EntityPanel } from '../../../workflow/editor/components/EntityPanel';
import { matchesCurveFilters } from '../../../workflow/editor/components/scopeOptionMatchers';
import { DATASET_DRAG_MIME, WELL_DRAG_MIME, type DatasetDragPayload, type WellDragPayload } from '../../../../shared/types/drag';
import { useProjectStore } from '../../../../shared/stores/projectStore';
import { crossplotDatasetSelectionId } from '../../../crossplot/crossplotDatasetSelectionId';
import { resolveCrossplotWellColor } from '../../../crossplot/resolveCrossplotWellColor';
import { SelectionColorButton } from '../../../crossplot/components/panels/SelectionColorButton';
import { PanelSection } from '../../../crossplot/components/panels/PanelSection';
import { useHistogramStore } from '../../histogramStore';

export function HistogramDatasetPanel(props: { documentId: string }) {
  const wells = useProjectStore((state) => state.wells ?? []);
  const document = useHistogramStore((state) => state.documents[props.documentId]);
  const addDataset = useHistogramStore((state) => state.addDataset);
  const removeDataset = useHistogramStore((state) => state.removeDataset);
  const fetchData = useHistogramStore((state) => state.fetchData);
  const [openPaletteWellId, setOpenPaletteWellId] = useState<string | null>(null);
  const datasets = document?.config.datasets ?? [];
  const curveName = document?.config.curve?.curveName?.toLowerCase() ?? '';
  const selectedWellIds = new Set(datasets.filter((dataset) => dataset.datasetId === null).map((dataset) => dataset.wellId));
  const activeSelectionsByWell = new Map(datasets.map((dataset) => [dataset.wellId, dataset]));
  const datasetSelectionsByName = datasets.filter((dataset) => dataset.datasetId !== null).reduce((map, dataset) => {
    const rows = map.get(dataset.datasetName) ?? [];
    rows.push(dataset);
    map.set(dataset.datasetName, rows);
    return map;
  }, new Map<string, typeof datasets>());
  const rowData = useMemo(() => {
    const mnemonicSet = curveName ? new Set([curveName]) : new Set<string>();
    const entries = wells.flatMap((well) => well.datasets.map((dataset) => ({
      well,
      dataset,
      satisfies: matchesCurveFilters(dataset, mnemonicSet, new Set(), true),
    })));
    const datasetRows = [...entries.reduce((map, entry) => {
      const row = map.get(entry.dataset.name) ?? { datasetIds: [] as string[], id: entry.dataset.name, meta: [] as string[], name: entry.dataset.name, satisfies: false };
      row.datasetIds.push(entry.dataset.id);
      if (!row.meta.includes(entry.well.well_name)) row.meta.push(entry.well.well_name);
      row.satisfies = row.satisfies || entry.satisfies || !curveName;
      map.set(entry.dataset.name, row);
      return map;
    }, new Map<string, { datasetIds: string[]; id: string; meta: string[]; name: string; satisfies: boolean }>()).values()].map((row) => ({
      ...row,
      meta: row.meta.length === 1 ? row.meta[0] : `${row.meta.length} wells`,
    }));
    const wellRows = wells.map((well) => ({
      id: well.well_id,
      name: well.well_name,
      meta: `${well.datasets.length} datasets`,
      satisfies: !curveName || well.datasets.some((dataset) => matchesCurveFilters(dataset, mnemonicSet, new Set(), true)),
    }));
    return {
      datasetRows,
      wellRows,
      matchingDatasetIds: datasetRows.filter((row) => row.satisfies).map((row) => row.id),
      matchingWellIds: wellRows.filter((row) => row.satisfies).map((row) => row.id),
    };
  }, [curveName, wells]);
  const refetch = () => void fetchData(props.documentId, { silent: true });
  const currentDatasets = () => useHistogramStore.getState().documents[props.documentId]?.config.datasets ?? [];
  const addEntry = (entry: { datasetId: string | null; datasetName: string; wellId: string; wellName: string }) => {
    addDataset(props.documentId, {
      selectionId: crossplotDatasetSelectionId(entry),
      wellId: entry.wellId,
      wellName: entry.wellName,
      datasetId: entry.datasetId,
      datasetName: entry.datasetName,
      color: resolveCrossplotWellColor(currentDatasets(), entry.wellId),
      visible: true,
    });
    refetch();
  };
  const addWellSelection = (wellId: string) => {
    const well = wells.find((item) => item.well_id === wellId);
    if (!well) return;
    currentDatasets().filter((dataset) => dataset.wellId === wellId).forEach((dataset) => removeDataset(props.documentId, dataset.selectionId));
    addEntry({ datasetId: null, datasetName: 'All datasets', wellId, wellName: well.well_name });
  };
  const addDatasetSelection = (datasetId: string) => {
    const match = wells.flatMap((well) => well.datasets.map((dataset) => ({ dataset, well }))).find((entry) => entry.dataset.id === datasetId);
    if (!match) return;
    currentDatasets().filter((dataset) => dataset.datasetId === null && dataset.wellId === match.well.well_id).forEach((dataset) => removeDataset(props.documentId, dataset.selectionId));
    addEntry({ datasetId: match.dataset.id, datasetName: match.dataset.name, wellId: match.well.well_id, wellName: match.well.well_name });
  };
  return <PanelSection title="Datasets">
    <div className="space-y-3">
      <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        const raw = event.dataTransfer.getData(WELL_DRAG_MIME);
        if (raw) addWellSelection((JSON.parse(raw) as WellDragPayload).wellId);
      }}>
        <EntityPanel
          label="Wells"
          rows={rowData.wellRows}
          selected={[...selectedWellIds]}
          onToggle={(wellId) => selectedWellIds.has(wellId)
            ? (currentDatasets().filter((dataset) => dataset.datasetId === null && dataset.wellId === wellId).forEach((dataset) => removeDataset(props.documentId, dataset.selectionId)), refetch())
            : addWellSelection(wellId)}
          onSelectAll={() => rowData.matchingWellIds.forEach((wellId) => { if (!selectedWellIds.has(wellId)) addWellSelection(wellId); })}
          onClearAll={() => { currentDatasets().filter((dataset) => dataset.datasetId === null).forEach((dataset) => removeDataset(props.documentId, dataset.selectionId)); refetch(); }}
          matchingIds={rowData.matchingWellIds}
          renderAccessory={(row) => {
            const dataset = activeSelectionsByWell.get(row.id);
            if (!dataset) return null;
            return <SelectionColorButton
              dataset={dataset}
              isOpen={openPaletteWellId === dataset.wellId}
              onOpenChange={setOpenPaletteWellId}
              onRecolor={(activeDataset, color) => {
                currentDatasets().filter((item) => item.wellId === activeDataset.wellId).forEach((item) => addDataset(props.documentId, { ...item, color }));
                refetch();
                setOpenPaletteWellId(null);
              }}
              value={dataset.wellId}
            />;
          }}
        />
      </div>
      <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        const raw = event.dataTransfer.getData(DATASET_DRAG_MIME);
        if (raw) addDatasetSelection((JSON.parse(raw) as DatasetDragPayload).datasetId);
      }}>
        <EntityPanel
          label="Datasets"
          rows={rowData.datasetRows.map((row) => ({ ...row, meta: datasetSelectionsByName.has(row.id) ? datasetSelectionsByName.get(row.id)!.map((dataset) => dataset.wellName).join(', ') : row.meta }))}
          selected={[...datasetSelectionsByName.keys()]}
          onToggle={(name) => datasetSelectionsByName.has(name)
            ? (datasetSelectionsByName.get(name)!.forEach((dataset) => removeDataset(props.documentId, dataset.selectionId)), refetch())
            : rowData.datasetRows.find((row) => row.id === name)?.datasetIds.forEach(addDatasetSelection)}
          onSelectAll={() => rowData.matchingDatasetIds.forEach((name) => { if (!datasetSelectionsByName.has(name)) rowData.datasetRows.find((row) => row.id === name)?.datasetIds.forEach(addDatasetSelection); })}
          onClearAll={() => { currentDatasets().filter((dataset) => dataset.datasetId !== null).forEach((dataset) => removeDataset(props.documentId, dataset.selectionId)); refetch(); }}
          matchingIds={rowData.matchingDatasetIds}
        />
      </div>
    </div>
  </PanelSection>;
}
