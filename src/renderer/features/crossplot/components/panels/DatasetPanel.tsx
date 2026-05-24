import { useShallow } from 'zustand/react/shallow';

import { useCrossplotStore } from '../../crossplotStore';
import { EntityPanel } from '../../../../workflow/components/EntityPanel';
import { DATASET_DRAG_MIME, WELL_DRAG_MIME, type DatasetDragPayload, type WellDragPayload } from '../../../../shared/types/drag';
import { PanelSection } from './PanelSection';
import { SelectionColorButton } from './SelectionColorButton';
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
        <div onDragOver={(event) => event.preventDefault()} onDrop={dropWell}>
          <EntityPanel
            label="Wells"
            rows={panel.wellRows}
            selected={panel.selectedWellIds}
            onToggle={panel.toggleWell}
            onSelectAll={() => panel.selectMatchingWells()}
            onClearAll={panel.clearWells}
            matchingIds={panel.matchingWellIds}
            renderAccessory={(row) => {
              const dataset = panel.wholeWellSelections.get(row.id);
              if (!dataset) return null;
              return <SelectionColorButton dataset={dataset} isOpen={panel.openPaletteSelectionId === dataset.selectionId} onOpenChange={panel.setOpenPaletteSelectionId} onRecolor={panel.recolorDataset} />;
            }}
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
            renderAccessory={(row) => <div className="flex items-center gap-1">{(panel.datasetSelectionsByName.get(row.id) ?? []).map((dataset) => <SelectionColorButton key={dataset.selectionId} dataset={dataset} isOpen={panel.openPaletteSelectionId === dataset.selectionId} onOpenChange={panel.setOpenPaletteSelectionId} onRecolor={panel.recolorDataset} />)}</div>}
          />
        </div>
      </div>
    </PanelSection>
  );
}
