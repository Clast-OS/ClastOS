import { useShallow } from 'zustand/react/shallow';

import { useCrossplotStore } from '../../crossplotStore';
import { EntityPanel } from '../../../workflow/editor/components/EntityPanel';
import { DATASET_DRAG_MIME, WELL_DRAG_MIME, type DatasetDragPayload, type WellDragPayload } from '../../../../shared/types/drag';
import { PanelSection } from './PanelSection';
import { SelectionColorButton } from './SelectionColorButton';
import { IntervalPanel } from './IntervalPanel';
import { useDatasetPanel } from './useDatasetPanel';

export function DatasetPanel() {
  const { activeChartId, charts } = useCrossplotStore(
    useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts })),
  );
  const chart = charts.find((item) => item.chartId === activeChartId) ?? null;
  const panel = useDatasetPanel(activeChartId, chart);
  if (!panel.isReady || !activeChartId || !chart) return null;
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
              const dataset = panel.activeSelectionsByWell.get(row.id);
              if (!dataset) return null;
              return <SelectionColorButton dataset={dataset} isOpen={panel.openPaletteWellId === dataset.wellId} onOpenChange={panel.setOpenPaletteWellId} onRecolor={panel.recolorWell} value={dataset.wellId} />;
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
          />
        </div>
        <IntervalPanel activeChartId={activeChartId} chart={chart} />
      </div>
    </PanelSection>
  );
}
