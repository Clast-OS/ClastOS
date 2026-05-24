import { useShallow } from 'zustand/react/shallow';

import { useCrossplotStore } from '../../crossplotStore';
import { EntityPanel } from '../../../../workflow/components/EntityPanel';
import { DATASET_DRAG_MIME, WELL_DRAG_MIME, type DatasetDragPayload, type WellDragPayload } from '../../../../shared/types/drag';
import { PanelSection } from './PanelSection';
import { DatasetRow } from './DatasetRow';
import { useDatasetPanel } from './useDatasetPanel';

export function DatasetPanel() {
  const { activeChartId, charts } = useCrossplotStore(
    useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts })),
  );
  const chart = charts.find((item) => item.chartId === activeChartId);
  if (!chart || !activeChartId) return null;
  const panel = useDatasetPanel(activeChartId, chart);
  const dropWell = (event: React.DragEvent) => {
    event.preventDefault();
    const raw = event.dataTransfer.getData(WELL_DRAG_MIME);
    if (!raw) return;
    panel.addWellSelection((JSON.parse(raw) as WellDragPayload).wellId);
  };
  const dropDataset = (event: React.DragEvent) => {
    event.preventDefault();
    const raw = event.dataTransfer.getData(DATASET_DRAG_MIME);
    if (!raw) return;
    panel.addDatasetSelection((JSON.parse(raw) as DatasetDragPayload).datasetId);
  };
  return (
    <PanelSection title="Datasets">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Active in Chart
          </div>
          {panel.activeDatasets.map((dataset) => (
            <DatasetRow
              key={dataset.selectionId}
              activeChartId={activeChartId}
              dataset={dataset}
              openPaletteWellId={panel.openPaletteWellId}
              recolorDataset={panel.recolorDataset}
              removeDataset={panel.removeDataset}
              setOpenPaletteWellId={panel.setOpenPaletteWellId}
              toggleDatasetVisibility={panel.toggleDatasetVisibility}
            />
          ))}
        </div>
        <div onDragOver={(event) => event.preventDefault()} onDrop={dropWell}>
          <EntityPanel
            label="Wells"
            rows={panel.wellRows}
            selected={panel.selectedWellIds}
            onToggle={panel.toggleWell}
            onSelectAll={() => panel.selectMatchingWells()}
            onClearAll={panel.clearWells}
            matchingIds={panel.matchingWellIds}
          />
        </div>
        <div onDragOver={(event) => event.preventDefault()} onDrop={dropDataset}>
          <EntityPanel
            label="Datasets"
            rows={panel.datasetRows}
            selected={panel.selectedDatasetIds}
            onToggle={panel.toggleProjectDataset}
            onSelectAll={() => panel.selectMatchingDatasets()}
            onClearAll={panel.clearDatasets}
            matchingIds={panel.matchingDatasetIds}
          />
        </div>
      </div>
    </PanelSection>
  );
}
