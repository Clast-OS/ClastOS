/* 
 * Agent Analysis:
 * - Designer state: Used hardcoded well names, toggle `showCoreData`.
 * - Integration: Reads actual `datasets` array from `analysisStore` chart config.
 * - Actions: Wire `updateChart` for `showCoreData` and `removeDataset`. 
 */

import { Eye, X, Plus, Database } from 'lucide-react';
import { PanelSection } from './PanelSection';
import { useAnalysisStore } from '../../../../stores/analysisStore';
import { useProjectStore } from '../../../../stores/projectStore';

export function DatasetPanel() {
  const { activeChartId, charts, removeDataset, toggleDatasetVisibility, updateChart, addDataset } = useAnalysisStore();
  const { wells } = useProjectStore();
  
  const chart = charts.find((c) => c.chartId === activeChartId);
  if (!chart || !activeChartId) return null;

  const currentWellIds = new Set(chart.datasets.map(d => d.wellId));
  const availableWells = wells.filter(w => !currentWellIds.has(w.well_id));

  const handleAddWell = (well: any) => {
    addDataset(activeChartId, {
      wellId: well.well_id,
      wellName: well.well_name,
      datasetId: null,
      datasetName: 'All Datasets',
      color: '', // Let store pick
      visible: true
    });
  };

  return (
    <PanelSection title="Datasets">
      <div className="space-y-3">
        {/* Active Datasets */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 px-1">Active in Chart</div>
          {chart.datasets.map(dataset => (
            <div key={dataset.wellId} className={`flex items-center gap-2 text-xs bg-[#1A1D27] p-1.5 rounded border border-slate-800 group transition-opacity ${dataset.visible ? 'opacity-100' : 'opacity-50'}`}>
              <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dataset.color }}></div>
              <span className="truncate flex-1 text-slate-300">{dataset.wellName} {dataset.datasetName && dataset.datasetName !== 'All Datasets' ? `/ ${dataset.datasetName}` : ''}</span>
              <button 
                className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer transition-opacity"
                onClick={() => toggleDatasetVisibility(activeChartId, dataset.wellId)}
                title={dataset.visible ? "Hide Well" : "Show Well"}
              >
                <Eye className="w-3 h-3" />
              </button>
              <button 
                className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer transition-opacity"
                onClick={() => removeDataset(activeChartId, dataset.wellId)}
                title="Remove Well"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          
          {chart.datasets.length === 0 && (
            <div className="text-xs text-slate-500 italic px-1 py-1">No wells loaded.</div>
          )}
        </div>

        {/* Available Project Wells */}
        {availableWells.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-slate-800/50">
            <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 px-1 flex items-center gap-1">
              <Database className="w-3 h-3" /> From Project
            </div>
            <div className="max-h-40 overflow-y-auto custom-scrollbar space-y-1 pr-1">
              {availableWells.map(well => (
                <div key={well.well_id} className="flex items-center gap-2 text-xs bg-[#0F1117] p-1.5 rounded hover:bg-slate-800/50 border border-transparent hover:border-slate-700 transition-all group">
                  <span className="truncate flex-1 text-slate-400 group-hover:text-slate-200">{well.well_name}</span>
                  <button 
                    onClick={() => handleAddWell(well)}
                    className="p-1 hover:text-purple-400 text-slate-600 cursor-pointer transition-colors"
                    title="Add to Crossplot"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        
        <div className="pt-2 pb-1 border-t border-slate-800/50">
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input 
              type="checkbox" 
              checked={chart.showCoreData} 
              onChange={(e) => updateChart(activeChartId, { showCoreData: e.target.checked })} 
              className="appearance-none w-4 h-4 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[4px] after:top-[2px] after:w-[5px] after:h-[9px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" 
            />
            <span className="flex-1">Overlay Core Data</span>
          </label>
        </div>

        <button className="w-full py-2 border border-dashed border-slate-700 hover:border-slate-500 rounded text-xs text-slate-500 hover:text-slate-300 transition-colors flex items-center justify-center gap-1 cursor-pointer">
          <Plus className="w-3 h-3" /> Drop wells or datasets here
        </button>
      </div>
    </PanelSection>
  );
}
