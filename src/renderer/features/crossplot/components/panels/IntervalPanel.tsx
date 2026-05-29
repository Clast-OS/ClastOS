import { ScopeInlineMultiSelect } from '../../../workflow/editor/components/ScopeInlineMultiSelect';
import { ScopeSearchPicker } from '../../../workflow/editor/components/ScopeSearchPicker';
import type { CrossplotConfig } from '../../types';

import { useIntervalPanel } from './useIntervalPanel';

export function IntervalPanel(props: { activeChartId: string; chart: CrossplotConfig }) {
  const panel = useIntervalPanel(props.activeChartId, props.chart);
  return <div className="rounded-[6px] border border-slate-800 bg-slate-900/40 p-3">
    <div className="flex items-center justify-between gap-3">
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Interval</span>
      <div className="flex rounded-[6px] bg-slate-950/70 p-1">
        {(['full', 'zones'] as const).map((mode) => <button
          key={mode}
          type="button"
          disabled={mode === 'zones' && !panel.hasZoneDatasets && panel.mode !== 'zones'}
          className={`rounded-[6px] px-3 py-1.5 text-xs transition-colors ${panel.mode === mode ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'} disabled:cursor-not-allowed disabled:text-slate-600`}
          onClick={() => panel.setMode(mode)}
        >
          {mode === 'full' ? 'Full' : 'Zones'}
        </button>)}
      </div>
    </div>
    {panel.mode === 'zones' && <div className="mt-3 space-y-2">
      {panel.hasZoneDatasets ? <>
        <ScopeSearchPicker emptyLabel="Select zone dataset" onChange={panel.setZoneDatasetName} options={panel.datasetOptions} value={panel.zoneDatasetName} />
        <ScopeInlineMultiSelect emptyLabel="All zones" onSetSelected={panel.setZoneNames} options={panel.zoneOptions} selected={panel.zoneNames} />
      </> : <p className="text-xs text-slate-500">No zonation datasets in the current crossplot selection.</p>}
    </div>}
  </div>;
}
