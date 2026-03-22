import { PLOT_CANVAS_UI } from './plotCanvas.constants';

export function PlotCanvasEmptyState(props: { loading: boolean; noAxes: boolean; noWells: boolean; show: boolean }) {
  if (!props.show) return null;
  const { Database, PlusCircle } = PLOT_CANVAS_UI.emptyIcons;
  const body = props.loading ? <div className="text-slate-500 text-xs font-mono animate-pulse uppercase tracking-widest">Initializing Engine...</div> : <div className="text-center p-8 border border-dashed border-slate-800 rounded-2xl bg-[#13161E]/50">{props.noWells ? <><Database className="w-10 h-10 text-slate-700 mx-auto mb-4" /><p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Drop Wells to Start</p></> : props.noAxes ? <><PlusCircle className="w-10 h-10 text-purple-500/30 mx-auto mb-4" /><p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Configure Axes in Sidebar</p></> : <><Database className="w-10 h-10 text-slate-700 mx-auto mb-4" /><p className="text-slate-500 text-xs font-medium uppercase tracking-wider">No points in viewport</p></>}</div>;
  return <div className="absolute inset-0 flex items-center justify-center bg-[#0F1117] z-40 pointer-events-none">{body}</div>;
}
