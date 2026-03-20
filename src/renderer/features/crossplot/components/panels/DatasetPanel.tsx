/* 
 * Agent Analysis:
 * - Designer state: Used hardcoded well names, toggle `showCoreData`.
 * - Integration: Reads actual `datasets` array from `analysisStore` chart config.
 * - Actions: Wire `updateChart` for `showCoreData` and `removeDataset`. 
 */

import { Eye, X, Plus, Database } from 'lucide-react';
import { PanelSection } from './PanelSection';
import { useCrossplotStore } from '../../crossplotStore';
import { useProjectStore } from '../../../../stores/projectStore';
import { useState } from 'react';

const WELL_COLORS = [
  '#10B981', '#3B82F6', '#F59E0B', '#EF4444',
  '#8B5CF6', '#06B6D4', '#EC4899', '#84CC16',
  '#F43F5E', '#14B8A6', '#F97316', '#A855F7',
  '#6366F1', '#D946EF', '#EAB308', '#22C55E'
];

export function DatasetPanel() {
  const { activeChartId, charts, removeDataset, toggleDatasetVisibility, updateChart, addDataset } = useCrossplotStore();
  const { wells } = useProjectStore();
  const [openPaletteWellId, setOpenPaletteWellId] = useState<string | null>(null);
  
  const chart = charts.find((c) => c.chartId === activeChartId);
  if (!chart || !activeChartId) return null;

  const currentWellIds = new Set(chart.datasets.map(d => d.wellId));
  const activeDatasets = chart.datasets;
  const availableWells = wells.filter(w => !currentWellIds.has(w.well_id));

  const handleAddWell = (well: { well_id: string, well_name: string }) => {
    const color = WELL_COLORS[activeDatasets.length % WELL_COLORS.length];
    addDataset(activeChartId, {
      wellId: well.well_id,
      wellName: well.well_name,
      datasetId: null,
      datasetName: 'All datasets',
      color,
      visible: true
    });
    // Immediately trigger data fetch
    useCrossplotStore.getState().fetchData(activeChartId);
  };

  return (
    <PanelSection title="Datasets">
      <div className="space-y-3">
        {/* Active Datasets */}
        <div className="space-y-1.5">
          <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1 px-1">Active in Chart</div>
          {activeDatasets.map(dataset => (
            <div key={dataset.wellId} className="relative group/well">
              <div className={`flex items-center gap-2 text-xs bg-[#1A1D27] p-1.5 rounded border border-slate-800 transition-opacity ${dataset.visible ? 'opacity-100' : 'opacity-50'}`}>
                <button 
                  className="w-3 h-3 rounded-full shrink-0 cursor-pointer hover:ring-2 hover:ring-white/50 transition-all border border-black/20" 
                  style={{ backgroundColor: dataset.color }}
                  onClick={() => setOpenPaletteWellId(openPaletteWellId === dataset.wellId ? null : dataset.wellId)}
                  title="Change Color"
                />
                <span className="truncate flex-1 text-slate-300">{dataset.wellName} {dataset.datasetName && dataset.datasetName !== 'All datasets' ? `/ ${dataset.datasetName}` : ''}</span>
                <button 
                  className="opacity-0 group-hover/well:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer transition-opacity"
                  onClick={() => toggleDatasetVisibility(activeChartId, dataset.wellId)}
                  title={dataset.visible ? "Hide Well" : "Show Well"}
                >
                  <Eye className="w-3 h-3" />
                </button>
                <button 
                  className="opacity-0 group-hover/well:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer transition-opacity"
                  onClick={() => removeDataset(activeChartId, dataset.wellId)}
                  title="Remove Well"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>

              {openPaletteWellId === dataset.wellId && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setOpenPaletteWellId(null)} />
                  <div className="absolute top-full left-0 mt-1 z-50 bg-[#1A1D27] border border-slate-700 rounded-md shadow-xl p-2 w-32 animate-in fade-in zoom-in duration-150">
                    <div className="grid grid-cols-4 gap-1.5">
                      {WELL_COLORS.map(color => (
                        <button
                          key={color}
                          className={`w-5 h-5 rounded-sm cursor-pointer hover:scale-110 transition-transform ${dataset.color === color ? 'ring-2 ring-white ring-offset-1 ring-offset-[#1A1D27]' : ''}`}
                          style={{ backgroundColor: color }}
                          onClick={() => {
                            addDataset(activeChartId, { ...dataset, color });
                            // fetchData is called inside addDataset if it exists, or here:
                            useCrossplotStore.getState().fetchData(activeChartId);
                            setOpenPaletteWellId(null);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
          
          {activeDatasets.length === 0 && (
            <div>
              {wells.length === 0 ? (
                <p className="text-xs text-slate-500 italic px-1 py-1">
                  No project open. Open a project first.
                </p>
              ) : (
                <div className="space-y-1">
                  <p className="text-[10px] text-slate-500 mb-2 px-1">
                    Click a well to add it to this crossplot:
                  </p>
                  <div className="max-h-40 overflow-y-auto custom-scrollbar space-y-1 pr-1">
                    {wells.map(well => (
                      <button
                        key={well.well_id}
                        onClick={() => handleAddWell(well)}
                        className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-slate-800 text-slate-300 hover:text-white flex items-center gap-2 transition-colors border border-transparent hover:border-slate-700"
                      >
                        <span className="shrink-0 w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="truncate">{well.well_name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Available Project Wells (shown when not empty too, for convenience) */}
        {activeDatasets.length > 0 && availableWells.length > 0 && (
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
