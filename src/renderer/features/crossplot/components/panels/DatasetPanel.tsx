import { useShallow } from 'zustand/react/shallow';

import { useCrossplotStore } from '../../crossplotStore';
import { PanelSection } from './PanelSection';
import { DatasetRow } from './DatasetRow';
import { ProjectDatasetPicker } from './ProjectDatasetPicker';
import { useDatasetPanel } from './useDatasetPanel';
import { WellPicker } from './WellPicker';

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
              key={dataset.wellId}
              activeChartId={activeChartId}
              dataset={dataset}
              openPaletteWellId={panel.openPaletteWellId}
              recolorDataset={panel.recolorDataset}
              removeDataset={panel.removeDataset}
              setOpenPaletteWellId={panel.setOpenPaletteWellId}
              toggleDatasetVisibility={panel.toggleDatasetVisibility}
            />
          ))}
          <WellPicker
            activeDatasets={panel.activeDatasets.length}
            addWell={panel.addWell}
            availableWells={panel.availableWells}
            wells={panel.wells}
          />
          <ProjectDatasetPicker
            addDataset={panel.addProjectDataset}
            datasets={panel.availableDatasets}
          />
        </div>
      </div>
    </PanelSection>
  );
}
