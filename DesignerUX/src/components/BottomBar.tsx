import { Settings, Maximize2, ChevronDown, Palette, Circle, CircleDot, Plus } from 'lucide-react';
import { useState } from 'react';

export default function BottomBar({ setRightPanelOpen, rightPanelOpen, activeState, activeTheme, setActiveTheme }: any) {
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const themes = ['Dark', 'Dark High Contrast', 'Deuteranopia safe', 'North Sea conventions', 'Gulf of Mexico conventions'];

  return (
    <div className="h-10 bg-[#1A1D27] border-t border-slate-800 flex items-center px-3 gap-3 shrink-0">
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 font-medium">X:</span>
        <button className="flex items-center gap-1 text-xs bg-[#0F1117] border border-slate-700 hover:border-slate-500 px-2 py-1 rounded text-slate-300 transition-colors cursor-pointer">
          NEU <ChevronDown className="w-3 h-3 opacity-50" />
        </button>
      </div>
      
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 font-medium">Y:</span>
        <button className="flex items-center gap-1 text-xs bg-[#0F1117] border border-slate-700 hover:border-slate-500 px-2 py-1 rounded text-slate-300 transition-colors cursor-pointer">
          DEN <ChevronDown className="w-3 h-3 opacity-50" />
        </button>
      </div>

      <div className="h-4 w-px bg-slate-700 mx-1"></div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 font-medium">Color:</span>
        <button className="flex items-center gap-1 text-xs bg-[#0F1117] border border-slate-700 hover:border-slate-500 px-2 py-1 rounded text-slate-300 transition-colors cursor-pointer">
          Well <ChevronDown className="w-3 h-3 opacity-50" />
        </button>
      </div>

      <div className="ml-auto flex items-center gap-4">
        {activeState === 'active' && (
          <span className="text-xs font-mono text-slate-400">4,231 pts</span>
        )}
        
        <div className="flex items-center gap-1">
          <div className="relative">
            <button 
              onClick={() => setShowThemeMenu(!showThemeMenu)} 
              className={`p-1.5 rounded transition-colors cursor-pointer ${showThemeMenu ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
              title="Color Theme"
            >
              <Palette className="w-4 h-4" />
            </button>
            {showThemeMenu && (
              <div className="absolute bottom-full right-0 mb-2 w-56 bg-[#1A1D27] border border-slate-700 rounded-md shadow-2xl py-1 z-50">
                <div className="px-3 py-2 border-b border-slate-700 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Color Theme</div>
                {themes.map(theme => (
                  <button key={theme} onClick={() => { setActiveTheme(theme); setShowThemeMenu(false); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
                    {activeTheme === theme ? <CircleDot className="w-3.5 h-3.5 text-purple-400" /> : <Circle className="w-3.5 h-3.5 text-slate-500" />}
                    {theme}
                  </button>
                ))}
                <div className="h-px bg-slate-700 my-1"></div>
                <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-purple-400 hover:bg-slate-800 hover:text-purple-300 transition-colors cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> Custom...
                </button>
              </div>
            )}
          </div>
          <button 
            className={`p-1.5 rounded transition-colors cursor-pointer ${rightPanelOpen ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            onClick={() => setRightPanelOpen(!rightPanelOpen)}
            title="Toggle Settings Panel"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer">
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
