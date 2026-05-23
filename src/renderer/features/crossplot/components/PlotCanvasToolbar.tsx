import { Plus } from 'lucide-react';

import { resolveCSSVar } from '../../canvas-engine/crossplotColorUtils';
import type { CrossplotSelectionTool } from '../types';
import { PLOT_CANVAS_UI } from './plotCanvas.constants';

export function PlotCanvasToolbar(props: {
  handleColorChange: (color: string) => void; handleToolChange: (tool: CrossplotSelectionTool) => void;
  selectionAction: 'add' | 'remove'; selectionColor: string; selectionTool: CrossplotSelectionTool;
  showPalette: boolean; toggleSelectionAction: () => void; setShowPalette: (open: boolean) => void;
}) {
  const { Trash2 } = PLOT_CANVAS_UI.menuActions;
  const selectionColorHex = resolveCSSVar(props.selectionColor);
  return (
    <div className="absolute top-4 left-0 z-20 flex flex-col gap-1 bg-[#13161E]/80 backdrop-blur-md border border-slate-800 border-l-0 rounded-r-md p-1 shadow-lg transition-all" onMouseEnter={() => props.setShowPalette(true)} onMouseLeave={() => props.setShowPalette(false)}>
      {PLOT_CANVAS_UI.tools.map(({ id, icon: Icon, label }) => (
        <button key={id} title={label} onClick={() => props.handleToolChange(id)} className={`p-1.5 rounded transition-colors cursor-pointer ${props.selectionTool === id ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}><Icon className="w-4 h-4" /></button>
      ))}
      {props.selectionTool !== 'pan' && props.showPalette && <div className="flex flex-col gap-2 py-1"><div className="h-px bg-slate-800 mx-1 my-1" />{PLOT_CANVAS_UI.selectionColors.map((color, index) => (
        <button key={`${index}-${color}`} onClick={() => props.handleColorChange(color)} className={`w-4 h-4 rounded-full mx-auto transition-all hover:scale-110 active:scale-95 ${props.selectionColor === color ? 'ring-2 ring-white ring-offset-2 ring-offset-[#13161E] scale-110' : 'opacity-60 hover:opacity-100'}`} style={{ backgroundColor: color }} />
      ))}<div className="h-px bg-slate-800 mx-1 my-1" />
        <button title="New Color" className="w-4 h-4 rounded-full mx-auto bg-slate-700/30 border border-slate-700 flex items-center justify-center hover:bg-slate-700 transition-colors relative cursor-pointer"><Plus className="w-2.5 h-2.5 text-slate-400" /><input type="color" className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" value={selectionColorHex} onChange={(event) => props.handleColorChange(event.target.value)} /></button>
        <button title={props.selectionAction === 'remove' ? 'Switch to Add Mode' : 'Eraser Mode (Delete points with any tool)'} onClick={props.toggleSelectionAction} className={`w-4 h-4 rounded-full mx-auto border transition-all cursor-pointer group flex items-center justify-center ${props.selectionAction === 'remove' ? 'bg-red-500 border-red-400 ring-2 ring-red-500/50' : 'bg-slate-700/30 border-slate-700 hover:bg-red-900/40 hover:border-red-800'}`}><Trash2 className={`w-2.5 h-2.5 transition-colors ${props.selectionAction === 'remove' ? 'text-white' : 'text-slate-500 group-hover:text-red-400'}`} /></button>
      </div>}
    </div>
  );
}
