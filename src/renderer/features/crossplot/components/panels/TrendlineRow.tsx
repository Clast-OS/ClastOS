import { Edit2, X } from 'lucide-react';

import type { CrossplotTrendline } from '../../types';

export function TrendlineRow(props: { activeChartId: string; removeTrendline: (chartId: string, trendlineId: string) => void; trendline: CrossplotTrendline; updateTrendline: (chartId: string, trendlineId: string, updates: Partial<CrossplotTrendline>) => void; }) {
  const { activeChartId, removeTrendline, trendline, updateTrendline } = props;
  return (
    <div className="flex items-center gap-2 text-xs group py-1">
      <input type="checkbox" checked={trendline.visible} onChange={(event) => updateTrendline(activeChartId, trendline.trendlineId, { visible: event.target.checked })} className="rounded bg-slate-800 border-slate-700 cursor-pointer" />
      <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: trendline.color }} />
      <div className="flex-1 flex flex-col overflow-hidden"><div className="flex justify-between items-center pr-2"><span className="text-slate-300 font-medium truncate">{trendline.label}</span>{trendline.r2 !== undefined && <span className="text-white font-mono font-bold shrink-0">R²={(trendline.r2 || 0).toFixed(3)}</span>}</div>{trendline.equationStr && <div className="flex justify-between items-center mt-0.5 pr-2"><span className="text-[10px] text-slate-500 font-mono truncate">{trendline.equationStr}</span>{trendline.rmse !== undefined && <span className="text-[9px] text-slate-600 font-mono shrink-0">RMSE={(trendline.rmse || 0).toFixed(3)}</span>}</div>}</div>
      <button className="opacity-0 group-hover:opacity-100 p-1 hover:text-white text-slate-400 cursor-pointer"><Edit2 className="w-3 h-3" /></button>
      <button onClick={() => removeTrendline(activeChartId, trendline.trendlineId)} className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 text-slate-400 cursor-pointer"><X className="w-3 h-3" /></button>
    </div>
  );
}
