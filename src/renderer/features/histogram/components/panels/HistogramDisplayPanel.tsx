import { PanelSection } from '../../../crossplot/components/panels/PanelSection';
import { useHistogramStore } from '../../histogramStore';

export function HistogramDisplayPanel(props: { documentId: string }) {
  const document = useHistogramStore((state) => state.documents[props.documentId]);
  const updateConfig = useHistogramStore((state) => state.updateConfig);
  const config = document?.config;
  const range = document?.data?.x_range;
  if (!config) return null;
  const setConfig = (updates: Partial<typeof config>) => updateConfig(props.documentId, updates, { refetch: true, silent: true });
  return <PanelSection title="Display">
    <div className="space-y-4">
      <div className="rounded-[12px] border border-slate-800 bg-[linear-gradient(180deg,rgba(15,23,42,0.7)_0%,rgba(9,14,22,0.8)_100%)] p-3">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Rendering</div>
            <div className="mt-1 text-xs text-slate-300">Tune the granularity and normalization of the histogram.</div>
          </div>
          <div className="rounded-full border border-slate-700 bg-slate-950/70 px-2 py-0.5 font-mono text-[10px] text-slate-400">{config.binCount} bins</div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
        <label className="space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">Bins</span>
          <input type="number" min={5} max={200} value={config.binCount} onChange={(event) => setConfig({ binCount: Math.max(5, Math.min(200, Number(event.target.value) || 50)) })} className="w-full rounded-[8px] border border-slate-700 bg-base px-2 py-1.5 font-mono text-xs outline-none transition-colors focus:border-emerald-500/40" />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">Normalize</span>
          <select value={config.normalize} onChange={(event) => setConfig({ normalize: event.target.value as typeof config.normalize })} className="w-full rounded-[8px] border border-slate-700 bg-base px-2 py-1.5 text-xs outline-none transition-colors focus:border-emerald-500/40">
            <option value="count">Count</option>
            <option value="percent">Percent</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">Grouping</span>
          <select value={config.groupMode} onChange={(event) => setConfig({ groupMode: event.target.value as typeof config.groupMode })} className="w-full rounded-[8px] border border-slate-700 bg-base px-2 py-1.5 text-xs outline-none transition-colors focus:border-emerald-500/40">
            <option value="well">Well</option>
            <option value="combined">Combined</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">Plot As</span>
          <select value={config.renderMode} onChange={(event) => setConfig({ renderMode: event.target.value as typeof config.renderMode })} className="w-full rounded-[8px] border border-slate-700 bg-base px-2 py-1.5 text-xs outline-none transition-colors focus:border-emerald-500/40">
            <option value="bars">Bars</option>
            <option value="line">Line</option>
          </select>
        </label>
        <label className="flex items-end gap-2 rounded-[10px] border border-slate-800 bg-slate-900/40 px-3 py-2 text-xs text-slate-300">
          <input type="checkbox" checked={config.xLog} onChange={(event) => setConfig({ xLog: event.target.checked })} className="rounded border-slate-700 bg-base" />
          <span className="font-medium">Log X axis</span>
        </label>
      </div>
      </div>
      <div className="rounded-[12px] border border-slate-800 bg-[linear-gradient(180deg,rgba(15,23,42,0.7)_0%,rgba(9,14,22,0.8)_100%)] p-3">
        <div className="mb-3">
          <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Range Window</div>
          <div className="mt-1 text-xs text-slate-300">Clamp the plotted distribution or leave the fields empty to use the natural data extent.</div>
          <div className="mt-2 rounded-[8px] border border-slate-800 bg-slate-950/60 px-2.5 py-2 font-mono text-[10px] text-slate-500">
            Auto range: {range?.min != null ? range.min.toFixed(2) : '–'} to {range?.max != null ? range.max.toFixed(2) : '–'}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
        <label className="space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">X Min</span>
          <input type="number" value={config.xMin ?? ''} placeholder={range?.min != null ? range.min.toFixed(2) : 'auto'} onChange={(event) => setConfig({ xMin: event.target.value ? Number(event.target.value) : null })} className="w-full rounded-[8px] border border-slate-700 bg-base px-2 py-1.5 font-mono text-xs outline-none transition-colors focus:border-emerald-500/40" />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-slate-400">X Max</span>
          <input type="number" value={config.xMax ?? ''} placeholder={range?.max != null ? range.max.toFixed(2) : 'auto'} onChange={(event) => setConfig({ xMax: event.target.value ? Number(event.target.value) : null })} className="w-full rounded-[8px] border border-slate-700 bg-base px-2 py-1.5 font-mono text-xs outline-none transition-colors focus:border-emerald-500/40" />
        </label>
      </div>
      </div>
    </div>
  </PanelSection>;
}
