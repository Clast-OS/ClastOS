import { useShallow } from 'zustand/react/shallow';

import { useCrossplotStore } from '../../crossplotStore';
import { EntityPanel } from '../../../../workflow/components/EntityPanel';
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
        <EntityPanel
          label="Wells"
          rows={panel.wellRows}
          selected={panel.selectedWellIds}
          onToggle={panel.toggleWell}
          onSelectAll={() => panel.selectMatchingWells()}
          onClearAll={panel.clearWells}
          matchingIds={panel.matchingWellIds}
        />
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
    </PanelSection>
  );
}
