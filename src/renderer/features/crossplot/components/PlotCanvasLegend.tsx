import type { CrossplotDataset } from '../types';
import { PLOT_CANVAS_UI } from './plotCanvas.constants';

export function PlotCanvasLegend({ datasets, show }: { datasets: CrossplotDataset[]; show: boolean }) {
  if (!show) return null;
  return (
    <div className="absolute top-4 right-4 z-20 bg-[#13161E]/90 backdrop-blur-sm border border-slate-800 rounded-md p-2 shadow-lg min-w-[120px] pointer-events-none">
      <div className="text-[10px] text-slate-500 font-semibold tracking-wider mb-1 uppercase">Wells</div>
      {datasets.map((dataset, index) => (
        <div key={dataset.selectionId} className="flex items-center gap-2 text-xs text-slate-300">
          <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dataset.color || PLOT_CANVAS_UI.legendColors[index % PLOT_CANVAS_UI.legendColors.length] }} />
          <span className="truncate">{dataset.datasetId ? `${dataset.wellName} / ${dataset.datasetName}` : (dataset.wellName || dataset.wellId)}</span>
        </div>
      ))}
    </div>
  );
}
