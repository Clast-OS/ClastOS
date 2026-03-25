import { Plus } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';

import { useCrossplotStore } from '../../crossplotStore';
import { PanelSection } from './PanelSection';
import { DatasetRow } from './DatasetRow';
import { useDatasetPanel } from './useDatasetPanel';
import { WellPicker } from './WellPicker';

export function DatasetPanel() {
  const { activeChartId, charts } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts })));
  const chart = charts.find((item) => item.chartId === activeChartId);
  if (!chart || !activeChartId) return null;
  const panel = useDatasetPanel(activeChartId, chart);
  return <PanelSection title="Datasets"><div className="space-y-3"><div className="space-y-1.5"><div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 px-1">Active in Chart</div>{panel.activeDatasets.map((dataset) => <DatasetRow key={dataset.wellId} activeChartId={activeChartId} dataset={dataset} openPaletteWellId={panel.openPaletteWellId} recolorDataset={panel.recolorDataset} removeDataset={panel.removeDataset} setOpenPaletteWellId={panel.setOpenPaletteWellId} toggleDatasetVisibility={panel.toggleDatasetVisibility} />)}<WellPicker activeDatasets={panel.activeDatasets.length} addWell={panel.addWell} availableWells={panel.availableWells} wells={panel.wells} /></div><div className="pt-2 pb-1 border-t border-slate-800/50"><label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer"><input type="checkbox" checked={chart.showCoreData} onChange={(event) => panel.updateChart(activeChartId, { showCoreData: event.target.checked })} className="appearance-none w-4 h-4 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[4px] after:top-[2px] after:w-[5px] after:h-[9px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /><span className="flex-1">Overlay Core Data</span></label></div><button className="w-full py-2 border border-dashed border-slate-700 hover:border-slate-500 rounded text-xs text-slate-500 hover:text-slate-300 transition-colors flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3 h-3" /> Drop wells or datasets here</button></div></PanelSection>;
}
