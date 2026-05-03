import { X, Plus, LayoutPanelLeft, Layers, PictureInPicture2, Maximize } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useCrossplotStore } from '../crossplotStore';

type CrossplotLayout = 'standalone' | 'split' | 'overlay' | 'floating';

export default function TabBar({
  layout,
  setLayout,
}: {
  layout?: CrossplotLayout;
  setLayout?: (layout: CrossplotLayout) => void;
}) {
  const { charts, activeChartId, setActiveChart, removeChart, addChart } = useCrossplotStore(useShallow((s) => ({ charts: s.charts, activeChartId: s.activeChartId, setActiveChart: s.setActiveChart, removeChart: s.removeChart, addChart: s.addChart })));

  return (
    <div className="h-9 bg-surface flex items-center border-b border-slate-800 select-none shrink-0">
      {charts.map((chart) => (
        <div 
          key={chart.chartId}
          onClick={() => setActiveChart(chart.chartId)}
          className={`flex items-center h-full px-4 border-r border-slate-800 text-xs font-medium min-w-[140px] group cursor-pointer transition-colors ${
             activeChartId === chart.chartId ? 'bg-base text-slate-200' : 'text-slate-500 hover:text-slate-300 hover:bg-surface/80'
          }`}
        >
          <span className="truncate">{chart.name || `${chart.xCurve || 'X'} vs ${chart.yCurve || 'Y'}`}</span>
          {charts.length > 1 && (
            <X 
              className="w-3 h-3 ml-auto opacity-50 hover:opacity-100" 
              onClick={(e) => { e.stopPropagation(); removeChart(chart.chartId); }}
            />
          )}
        </div>
      ))}
      <button
        className="h-full px-3 text-slate-500 hover:text-slate-300 hover:bg-surface/80 transition-colors cursor-pointer"
        onClick={() => addChart({ name: `Crossplot ${charts.length + 1}`, datasets: [], groups: [], xCurve: null, yCurve: null, colorCurve: null, xLog: false, yLog: false, xReversed: false, yReversed: false, xMin: null, xMax: null, yMin: null, yMax: null, colorBy: 'well', colorRamp: 'blue_red', colorMin: null, colorMax: null, filters: [], trendlines: [], pointSize: 3, showXHist: true, showYHist: true, showMineralLines: true, hasY2: false, showCoreData: false, pointShape: 'Circle', filteredOpacity: 15, pointBorderWidth: 0, pointBorderColor: '#000000', gridColor: 'var(--color-scrollbar-thumb)', gridWidth: 1, gridType: 'solid', gridLines: 10, lightMode: false })}
        title="New Crossplot"
      >
        <Plus className="w-4 h-4" />
      </button>

      {setLayout && (
        <div className="ml-auto flex items-center pr-2 gap-1">
          <button 
            className={`p-1.5 rounded cursor-pointer ${layout === 'standalone' ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}
            onClick={() => setLayout('standalone')}
            title="Standalone View"
          >
            <Maximize className="w-4 h-4" />
          </button>
          <button 
            className={`p-1.5 rounded cursor-pointer ${layout === 'split' ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}
            onClick={() => setLayout('split')}
            title="Split View"
          >
            <LayoutPanelLeft className="w-4 h-4" />
          </button>
          <button 
            className={`p-1.5 rounded cursor-pointer ${layout === 'overlay' ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}
            onClick={() => setLayout('overlay')}
            title="Overlay View"
          >
            <Layers className="w-4 h-4" />
          </button>
          <button 
            className={`p-1.5 rounded cursor-pointer ${layout === 'floating' ? 'bg-slate-800 text-slate-200' : 'text-slate-500 hover:text-slate-300'}`}
            onClick={() => setLayout('floating')}
            title="Floating Window"
          >
            <PictureInPicture2 className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
