import { ChevronDown, ChevronRight, Eye, X, Plus, Edit2, AlertTriangle, Bookmark, Search } from 'lucide-react';
import { useState } from 'react';

function PanelSection({ title, defaultOpen = true, children, badge }: any) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  
  return (
    <div className="border-b border-slate-800/50">
      <button 
        className="w-full flex items-center px-4 py-2.5 text-xs font-semibold tracking-wider text-slate-400 hover:text-slate-200 transition-colors uppercase cursor-pointer"
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? <ChevronDown className="w-3 h-3 mr-2" /> : <ChevronRight className="w-3 h-3 mr-2" />}
        {title}
        {badge && <span className="ml-auto bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded text-[10px]">{badge}</span>}
      </button>
      {isOpen && <div className="px-4 pb-3 pt-1">{children}</div>}
    </div>
  );
}

export default function RightPanel({ 
  showXHist, setShowXHist, showYHist, setShowYHist, 
  hasY2, setHasY2, showCoreData, setShowCoreData,
  pointShape, setPointShape, filteredOpacity, setFilteredOpacity,
  pointBorder, setPointBorder, borderColor, setBorderColor
}: any) {
  return (
    <div className="w-[280px] lg:w-[320px] bg-[#13161E] border-l border-slate-800 flex flex-col overflow-y-auto shrink-0">
      
      <PanelSection title="Datasets">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs bg-[#1A1D27] p-1.5 rounded border border-slate-800 group">
            <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></div>
            <span className="truncate flex-1 text-slate-300">15/9-19 / Raw LAS</span>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Eye className="w-3 h-3" /></button>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
          </div>
          <div className="flex items-center gap-2 text-xs bg-[#1A1D27] p-1.5 rounded border border-slate-800 group">
            <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></div>
            <span className="truncate flex-1 text-slate-300">31/2-7 / Run 2</span>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Eye className="w-3 h-3" /></button>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
          </div>
          
          <div className="pt-2 pb-1 border-t border-slate-800/50 mt-2">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={showCoreData} onChange={(e) => setShowCoreData(e.target.checked)} className="appearance-none w-4 h-4 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[4px] after:top-[2px] after:w-[5px] after:h-[9px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" />
              <span className="flex-1">Overlay Core Data</span>
            </label>
            <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1.5 pl-5">
              <span>Depth tolerance</span>
              <div className="flex items-center gap-1">
                <input type="text" defaultValue="±0.5" className="w-10 bg-[#0F1117] border border-slate-700 text-center rounded px-1 py-0.5 outline-none focus:border-slate-500" />
                <span>m</span>
              </div>
            </div>
          </div>

          <button className="w-full mt-2 py-2 border border-dashed border-slate-700 hover:border-slate-500 rounded text-xs text-slate-500 hover:text-slate-300 transition-colors flex items-center justify-center gap-1 cursor-pointer">
            <Plus className="w-3 h-3" /> Drop wells or datasets here
          </button>
        </div>
      </PanelSection>

      <PanelSection title="Axes">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 w-4">X</span>
            <div className="flex-1 bg-[#0F1117] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-300 flex items-center gap-2">
              <Search className="w-3 h-3 text-slate-500" />
              <span className="truncate">NEU — Neutron Porosity</span>
            </div>
            <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
              <input type="checkbox" className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> log
            </label>
            <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
              <input type="checkbox" defaultChecked className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> rev
            </label>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 w-4">{hasY2 ? 'Y1' : 'Y'}</span>
            <div className="flex-1 bg-[#0F1117] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-300 flex items-center gap-2">
              <Search className="w-3 h-3 text-slate-500" />
              <span className="truncate">{hasY2 ? 'SW — Water Saturation' : 'DEN — Bulk Density'}</span>
            </div>
            <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
              <input type="checkbox" className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> log
            </label>
            <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
              <input type="checkbox" defaultChecked className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> rev
            </label>
            {hasY2 && <div className="w-3 h-3 rounded-full bg-blue-500 cursor-pointer ring-1 ring-white/20 ml-1 shrink-0"></div>}
          </div>
          {hasY2 ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 w-4">Y2</span>
              <div className="flex-1 bg-[#0F1117] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-300 flex items-center gap-2">
                <Search className="w-3 h-3 text-slate-500" />
                <span className="truncate">HEIGHT — Ht above FWL</span>
              </div>
              <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                <input type="checkbox" className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> log
              </label>
              <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                <input type="checkbox" className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> rev
              </label>
              <div className="w-3 h-3 rounded-full bg-emerald-500 cursor-pointer ring-1 ring-white/20 ml-1 shrink-0"></div>
              <button onClick={() => setHasY2(false)} className="text-slate-500 hover:text-red-400 cursor-pointer"><X className="w-3 h-3" /></button>
            </div>
          ) : (
            <div className="flex items-center gap-2 pl-6">
              <button onClick={() => setHasY2(true)} className="text-[10px] text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer">
                <Plus className="w-3 h-3" /> Add Y2
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 w-4">Z</span>
            <div className="flex-1 bg-[#0F1117] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-500 italic flex items-center gap-2">
              <Search className="w-3 h-3 text-slate-500" />
              <span className="truncate">None — (color mapping)</span>
            </div>
            <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
              <input type="checkbox" className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> log
            </label>
            <div className="w-[38px]"></div>
          </div>
        </div>
      </PanelSection>

      <PanelSection title="Filters" badge="3 active">
        <div className="space-y-1.5">
          <div className="flex justify-end mb-1 relative group/presets">
            <button className="text-[10px] text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer transition-colors">
              <Bookmark className="w-3 h-3" /> Presets
            </button>
            <div className="absolute top-full right-0 mt-1 w-48 bg-[#1A1D27] border border-slate-700 rounded-md shadow-xl opacity-0 group-hover/presets:opacity-100 pointer-events-none group-hover/presets:pointer-events-auto z-50 transition-opacity">
              <div className="px-3 py-2 border-b border-slate-700 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Saved Filters</div>
              <button className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">Clean Sand (GR &lt; 50)</button>
              <button className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">Pay Zone (Por &gt; 15%)</button>
              <div className="border-t border-slate-700"></div>
              <button className="w-full text-left px-3 py-2 text-xs text-purple-400 hover:bg-slate-800 hover:text-purple-300 transition-colors flex items-center gap-1 cursor-pointer"><Plus className="w-3 h-3" /> Save Current</button>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs group">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
            <span className="flex-1 text-slate-300 truncate">AND GR &lt; 50 GAPI</span>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Edit2 className="w-3 h-3" /></button>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
          </div>
          <div className="flex items-center gap-2 text-xs group">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
            <span className="flex-1 text-slate-300 truncate">AND RHOB &gt; 2.1 AND &lt; 2.65</span>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Edit2 className="w-3 h-3" /></button>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
          </div>
          <div className="flex items-center gap-2 text-xs group opacity-50">
            <div className="w-1.5 h-1.5 rounded-full border border-slate-500"></div>
            <span className="flex-1 text-slate-500 truncate line-through">AND Formation: Brent</span>
            <div className="relative group/tooltip">
              <AlertTriangle className="w-3 h-3 text-amber-500 cursor-help" />
              <div className="absolute bottom-full right-0 mb-2 w-64 p-2 bg-slate-800 text-slate-200 text-[10px] rounded shadow-xl opacity-0 group-hover/tooltip:opacity-100 pointer-events-none z-50 transition-opacity">
                Formation tops not yet loaded for this project. Import a tops CSV to activate this filter. The filter is saved and will activate automatically when tops are loaded.
              </div>
            </div>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Edit2 className="w-3 h-3" /></button>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
          </div>
          
          <div className="flex flex-wrap gap-1.5 mt-3">
            <button className="px-2 py-1 bg-[#1A1D27] border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">+ Depth</button>
            <button className="px-2 py-1 bg-[#1A1D27] border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">+ Curve</button>
            <button className="px-2 py-1 bg-[#1A1D27] border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">+ Formation</button>
            <button className="px-2 py-1 bg-[#1A1D27] border border-slate-700 hover:border-slate-500 text-[10px] text-slate-300 rounded transition-colors cursor-pointer">+ Cluster</button>
          </div>
          <div className="text-[10px] text-slate-500 mt-2 font-mono">
            Showing 4,231 of 29,754 points
          </div>
        </div>
      </PanelSection>

      <PanelSection title="Trendlines" badge={hasY2 ? "3 active" : "2 active"}>
        <div className="space-y-1.5">
          <div className="flex justify-end mb-1 relative group/presets">
            <button className="text-[10px] text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer transition-colors">
              <Bookmark className="w-3 h-3" /> Presets
            </button>
            <div className="absolute top-full right-0 mt-1 w-48 bg-[#1A1D27] border border-slate-700 rounded-md shadow-xl opacity-0 group-hover/presets:opacity-100 pointer-events-none group-hover/presets:pointer-events-auto z-50 transition-opacity">
              <div className="px-3 py-2 border-b border-slate-700 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Saved Trendlines</div>
              <button className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">Default J-Function</button>
              <button className="w-full text-left px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">Field A - Linear</button>
              <div className="border-t border-slate-700"></div>
              <button className="w-full text-left px-3 py-2 text-xs text-purple-400 hover:bg-slate-800 hover:text-purple-300 transition-colors flex items-center gap-1 cursor-pointer"><Plus className="w-3 h-3" /> Save Current</button>
            </div>
          </div>
          {hasY2 && (
            <div className="mb-4 border border-slate-700 rounded-md overflow-hidden">
              <div className="bg-slate-800/50 px-3 py-2 border-b border-slate-700 flex justify-between items-center">
                <span className="text-xs font-medium text-slate-200">Saturation Height Function</span>
                <button className="text-slate-400 hover:text-white cursor-pointer"><X className="w-3 h-3" /></button>
              </div>
              <div className="p-3 space-y-3 bg-[#13161E]">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">Model</span>
                  <select className="bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 outline-none">
                    <option>J-function</option>
                    <option>Brooks-Corey</option>
                    <option>Lambda</option>
                    <option>Custom</option>
                  </select>
                </div>
                <div className="text-[10px] font-mono text-slate-300 text-center py-1.5 bg-[#0F1117] rounded border border-slate-800">
                  Sw = a × (H / φ^b)^c
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">a</span>
                    <input type="text" defaultValue="0.100" className="w-full bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-1.5 py-1 font-mono outline-none focus:border-slate-500" />
                  </div>
                  <div className="flex-1 flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">b</span>
                    <input type="text" defaultValue="2.000" className="w-full bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-1.5 py-1 font-mono outline-none focus:border-slate-500" />
                  </div>
                  <div className="flex-1 flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">c</span>
                    <input type="text" defaultValue="-0.500" className="w-full bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-1.5 py-1 font-mono outline-none focus:border-slate-500" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <span className="text-[10px] text-slate-400">Free water level</span>
                  <div className="flex gap-2">
                    <select className="flex-1 bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 outline-none">
                      <option>Formation top</option>
                    </select>
                    <span className="text-[10px] text-slate-500 self-center">or</span>
                    <input type="text" placeholder="depth" className="flex-1 bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 outline-none focus:border-slate-500" />
                  </div>
                </div>
                <div className="flex items-center gap-4 pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" defaultChecked className="rounded-sm bg-slate-800 border-slate-700 w-3 h-3" />
                    <span className="text-[10px] text-slate-300">Show Sw = 0.2 line</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" defaultChecked className="rounded-sm bg-slate-800 border-slate-700 w-3 h-3" />
                    <span className="text-[10px] text-slate-300">Show Sw = 0.5 line</span>
                  </label>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-800">
                  <span className="text-[10px] text-slate-400">R² against log Sw:</span>
                  <span className="text-xs font-mono font-bold text-white">0.891</span>
                </div>
                <button className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded transition-colors border border-slate-700 cursor-pointer">
                  Export as Sw curve to well
                </button>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 text-xs group">
            <div className="w-1.5 h-1.5 rounded-full bg-purple-500"></div>
            <div className="flex-1 flex flex-col">
              <div className="flex justify-between items-center">
                <span className="text-slate-300 font-medium">Linear</span>
                <span className="text-white font-mono font-bold">R²=0.847</span>
              </div>
              <div className="flex justify-between items-center mt-0.5">
                <span className="text-[10px] text-slate-500 font-mono">y = -0.52x + 2.84</span>
                <span className="text-[9px] text-slate-600 font-mono">RMSE=0.041</span>
              </div>
            </div>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Edit2 className="w-3 h-3" /></button>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
          </div>
          <div className="flex items-center gap-2 text-xs group">
            <div className="w-1.5 h-1.5 rounded-full bg-blue-400"></div>
            <div className="flex-1 flex flex-col">
              <div className="flex justify-between items-center">
                <span className="text-slate-300 font-medium">Poly (2)</span>
                <span className="text-white font-mono font-bold">R²=0.891</span>
              </div>
            </div>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Edit2 className="w-3 h-3" /></button>
            <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
          </div>
          
          <button className="w-full mt-2 py-1.5 border border-dashed border-slate-700 hover:border-slate-500 rounded text-xs text-slate-500 hover:text-slate-300 transition-colors flex items-center justify-center gap-1 cursor-pointer">
            <Plus className="w-3 h-3" /> Add Trendline
          </button>
          
          <div className="flex items-center gap-2 mt-2">
            <span className="text-[10px] text-slate-500">Applied to:</span>
            <button className="flex items-center gap-1 text-[10px] bg-[#0F1117] border border-slate-700 px-1.5 py-0.5 rounded text-slate-300 cursor-pointer">
              All points <ChevronDown className="w-3 h-3 opacity-50" />
            </button>
          </div>
        </div>
      </PanelSection>

      <PanelSection title="Reference Lines">
        <div className="space-y-2">
          <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
            <input type="checkbox" defaultChecked className="mt-0.5 appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" />
            <div className="flex flex-col gap-1">
              <span>Mineral lines (auto)</span>
              <div className="flex items-center gap-3 text-[10px] text-slate-400">
                <span className="flex items-center gap-1"><div className="w-3 h-1 bg-amber-500 rounded-sm"></div> Sandstone</span>
                <span className="flex items-center gap-1"><div className="w-3 h-1 bg-slate-400 rounded-sm"></div> Limestone</span>
                <span className="flex items-center gap-1"><div className="w-3 h-1 bg-cyan-500 rounded-sm"></div> Dolomite</span>
              </div>
            </div>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
            <input type="checkbox" className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> Fluid lines
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
            <input type="checkbox" className="appearance-none w-3 h-3 border border-slate-600 rounded-sm checked:bg-purple-500 checked:border-purple-500 cursor-pointer relative after:content-[''] after:absolute after:hidden checked:after:block after:left-[3px] after:top-[1px] after:w-[4px] after:h-[7px] after:border-r-2 after:border-b-2 after:border-white after:rotate-45" /> Porosity contours
          </label>
        </div>
      </PanelSection>

      <PanelSection title="Display">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">X Histogram (Top)</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" checked={showXHist} onChange={(e) => setShowXHist(e.target.checked)} />
              <div className="w-7 h-4 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-purple-500"></div>
            </label>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Y Histogram (Right)</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" checked={showYHist} onChange={(e) => setShowYHist(e.target.checked)} />
              <div className="w-7 h-4 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-purple-500"></div>
            </label>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Point size</span>
            <div className="flex items-center gap-2">
              <input type="range" min="1" max="10" defaultValue="3" className="w-24 accent-purple-500 cursor-pointer" />
              <span className="font-mono text-slate-500 w-6 text-right">3px</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Opacity</span>
            <div className="flex items-center gap-2">
              <input type="range" min="10" max="100" defaultValue="60" className="w-24 accent-purple-500 cursor-pointer" />
              <span className="font-mono text-slate-500 w-6 text-right">60%</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Density mode</span>
            <button className="flex items-center gap-1 text-xs bg-[#0F1117] border border-slate-700 px-2 py-1 rounded text-slate-300 cursor-pointer">
              Auto <ChevronDown className="w-3 h-3 opacity-50" />
            </button>
          </div>

          <div className="h-px bg-slate-800 my-2"></div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Point shape</span>
            <select value={pointShape} onChange={(e) => setPointShape(e.target.value)} className="bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 outline-none w-24">
              <option>Circle</option>
              <option>Diamond</option>
              <option>Square</option>
              <option>Triangle</option>
              <option>Cross</option>
              <option>X mark</option>
            </select>
          </div>

          <div className="flex flex-col gap-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Filtered opacity</span>
              <div className="flex items-center gap-2">
                <input type="range" min="0" max="50" value={filteredOpacity} onChange={(e) => setFilteredOpacity(parseInt(e.target.value))} className="w-24 accent-purple-500 cursor-pointer" />
                <span className="font-mono text-slate-500 w-8 text-right">{filteredOpacity}%</span>
              </div>
            </div>
            <span className="text-[10px] text-slate-500 italic">Hidden (0%) or dimmed (&gt;0%)</span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Border</span>
            <select value={pointBorder} onChange={(e) => setPointBorder(e.target.value)} className="bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 outline-none w-24">
              <option>None</option>
              <option>Thin</option>
              <option>Thick</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Border color</span>
            <div className="flex items-center gap-2">
              <select value={borderColor} onChange={(e) => setBorderColor(e.target.value)} className="bg-[#0F1117] border border-slate-700 text-xs text-slate-200 rounded px-2 py-1 outline-none w-20">
                <option>Auto</option>
                <option>Custom</option>
              </select>
              <div className={`w-4 h-4 rounded-sm border border-slate-600 ${borderColor === 'Custom' ? 'bg-purple-500' : 'bg-slate-300'}`}></div>
            </div>
          </div>
        </div>
      </PanelSection>

    </div>
  );
}
