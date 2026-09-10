import { useShallow } from 'zustand/react/shallow';
import { useCrossplotStore } from '../../crossplotStore';
import type { PickettOverlayConfig } from '../../types';
import { PanelSection } from './PanelSection';

export function PickettLinesPanel() {
  const { activeChartId, charts, updateChart } = useCrossplotStore(useShallow((s) => ({ activeChartId: s.activeChartId, charts: s.charts, updateChart: s.updateChart })));
  const chart = charts.find((item) => item.chartId === activeChartId);
  const overlay = chart?.pickettOverlay;
  if (!activeChartId || !overlay) return null;
  const updateOverlay = (updates: Partial<PickettOverlayConfig>) => {
    const latestOverlay = useCrossplotStore.getState().charts.find((item) => item.chartId === activeChartId)?.pickettOverlay ?? overlay;
    updateChart(activeChartId, { pickettOverlay: { ...latestOverlay, ...updates } });
  };

  return (
    <PanelSection title="Pickett Lines">
      <div className="space-y-3">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={overlay.enabled}
            onChange={(event) => updateOverlay({ enabled: event.target.checked })}
            className="h-3 w-3 rounded-sm border border-slate-600 bg-slate-950 checked:bg-amber-500 checked:border-amber-500"
          />
          Water saturation lines
        </label>
        <div className="grid grid-cols-2 gap-2">
          <PickettNumberInput label="Rw" value={overlay.rw} onChange={(value) => updateOverlay({ rw: value })} />
          <PickettNumberInput label="a" value={overlay.a} onChange={(value) => updateOverlay({ a: value })} />
          <PickettNumberInput label="m" value={overlay.m} onChange={(value) => updateOverlay({ m: value })} />
          <PickettNumberInput label="n" value={overlay.n} onChange={(value) => updateOverlay({ n: value })} />
        </div>
      </div>
    </PanelSection>
  );
}

function PickettNumberInput({ label, onChange, value }: { label: string; onChange: (value: number) => void; value: number }) {
  return (
    <label className="grid gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
      {label}
      <input
        aria-label={`Pickett ${label}`}
        className="w-full rounded-[6px] border border-slate-700 bg-slate-950 px-2 py-1.5 text-center font-mono text-xs text-slate-200 outline-none focus:border-amber-500"
        min="0.000001"
        step="0.01"
        type="number"
        value={value}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next) && next > 0) onChange(next);
        }}
      />
    </label>
  );
}
