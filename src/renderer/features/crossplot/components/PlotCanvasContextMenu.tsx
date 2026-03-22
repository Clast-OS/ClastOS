import type { CrossplotSelectionTool } from '../types';
import { PLOT_CANVAS_UI } from './plotCanvas.constants';

export function PlotCanvasContextMenu(props: {
  contextMenu: { x: number; y: number }; handleToolChange: (tool: CrossplotSelectionTool) => void;
  onClearSelection: () => void; selectionTool: CrossplotSelectionTool;
}) {
  const { Copy, Download, Trash2 } = PLOT_CANVAS_UI.menuActions;
  return (
    <div className="absolute z-50 w-48 bg-[#1A1D27] border border-slate-700 rounded-md shadow-2xl py-1 overflow-hidden" style={{ left: props.contextMenu.x, top: props.contextMenu.y }}>
      {PLOT_CANVAS_UI.tools.map(({ id, icon: Icon, label }) => (
        <button key={id} className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors cursor-pointer ${props.selectionTool === id ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`} onClick={() => props.handleToolChange(id)}><Icon className="w-3.5 h-3.5" /> {label}</button>
      ))}
      <div className="h-px bg-slate-700 my-1" />
      <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#F87171] hover:bg-red-900/20 transition-colors cursor-pointer" onClick={props.onClearSelection}><Trash2 className="w-3.5 h-3.5" /> Clear Selection</button>
      <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copy Image</button>
      <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"><Download className="w-3.5 h-3.5" /> Export Data</button>
    </div>
  );
}
