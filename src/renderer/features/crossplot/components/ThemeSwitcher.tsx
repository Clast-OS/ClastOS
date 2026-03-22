import { Moon, Sun } from 'lucide-react';
import { useCrossplotStore } from '../crossplotStore';

export default function ThemeSwitcher() {
  const { activeChartId, charts, updateChart } = useCrossplotStore();
  const chart = charts.find((c: any) => c.chartId === activeChartId);

  if (!chart || !activeChartId) return null;

  return (
    <button 
      onClick={() => updateChart(activeChartId, { lightMode: !chart.lightMode })} 
      className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
      title="Toggle Light/Dark Contrast"
    >
      {chart.lightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
    </button>
  );
}
