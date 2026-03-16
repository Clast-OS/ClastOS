/* 
 * Agent Analysis:
 * - Designer state: Purely presentational mock for reference lines.
 * - Integration: Reads template lines data if present. Kept simple for now. 
 */

import { PanelSection } from './PanelSection';

export function ReferenceLinesPanel() {
  return (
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
  );
}
