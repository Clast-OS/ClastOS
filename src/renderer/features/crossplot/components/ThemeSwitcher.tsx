/* 
 * Agent Analysis:
 * - Designer state: Toggles theme dropdown.
 * - Integration: Hooks directly into `appStore.setTheme` and lists themes via dynamic import discovery.
 */

import { useState } from 'react';
import { Palette, CircleDot, Circle, Plus } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';

// @ts-ignore: Vite meta.glob
const themeModules = import.meta.glob('../themes/*.ts', { eager: true });
const availableThemes = Object.keys(themeModules)
  .filter((key) => !key.includes('index.ts'))
  .map((key) => {
    const mod = themeModules[key] as any;
    return mod.THEME;
  })
  .filter(Boolean);

export default function ThemeSwitcher() {
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const { activeThemeId, setTheme } = useAppStore();

  return (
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
          {availableThemes.map(theme => (
            <button 
              key={theme.id} 
              onClick={() => { setTheme(theme.id); setShowThemeMenu(false); }} 
              className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              {activeThemeId === theme.id ? <CircleDot className="w-3.5 h-3.5 text-purple-400" /> : <Circle className="w-3.5 h-3.5 text-slate-500" />}
              {theme.name}
            </button>
          ))}
          <div className="h-px bg-slate-700 my-1"></div>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-purple-400 hover:bg-slate-800 hover:text-purple-300 transition-colors cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Custom...
          </button>
        </div>
      )}
    </div>
  );
}
