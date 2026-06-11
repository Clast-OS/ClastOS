import { useEffect, useMemo } from 'react';

import { ScopeInlineMultiSelect } from '../../../workflow/editor/components/ScopeInlineMultiSelect';
import { ScopeSearchPicker } from '../../../workflow/editor/components/ScopeSearchPicker';
import { PanelSection } from '../../../crossplot/components/panels/PanelSection';
import { useProjectStore } from '../../../../shared/stores/projectStore';
import { useHistogramStore } from '../../histogramStore';

export function HistogramIntervalPanel(props: { documentId: string }) {
  const wells = useProjectStore((state) => state.wells ?? []);
  const document = useHistogramStore((state) => state.documents[props.documentId]);
  const updateConfig = useHistogramStore((state) => state.updateConfig);
  const config = document?.config;
  const selectedWellIds = useMemo(() => new Set(config?.datasets.map((dataset) => dataset.wellId) ?? []), [config?.datasets]);
  const zoneDatasets = useMemo(() => wells.flatMap((well) => (
    selectedWellIds.has(well.well_id)
      ? well.datasets.filter((dataset) => dataset.dataset_type === 'zonation')
      : []
  )).reduce((map, dataset) => {
    const names = map.get(dataset.name) ?? new Set<string>();
    (dataset.zones ?? []).forEach((zone) => zone.name && names.add(zone.name));
    map.set(dataset.name, names);
    return map;
  }, new Map<string, Set<string>>()), [selectedWellIds, wells]);
  const datasetOptions = [...zoneDatasets.keys()].sort((a, b) => a.localeCompare(b));
  const zoneDatasetName = config?.zoneDatasetName ?? datasetOptions[0] ?? '';
  const zoneOptions = [...(zoneDatasets.get(zoneDatasetName) ?? new Set<string>())].sort((a, b) => a.localeCompare(b));

  useEffect(() => {
    if (!config || config.intervalMode !== 'zones') return;
    if (datasetOptions.length === 0) return;
    if (datasetOptions.includes(zoneDatasetName)) return;
    updateConfig(props.documentId, { zoneDatasetName: datasetOptions[0] ?? null, zoneNames: [] }, { refetch: true, silent: true });
  }, [config, datasetOptions, props.documentId, updateConfig, zoneDatasetName]);

  if (!config) return null;
  return <PanelSection title="Interval">
    <div className="space-y-3 rounded-[12px] border border-slate-800 bg-[linear-gradient(180deg,rgba(15,23,42,0.82)_0%,rgba(9,14,22,0.86)_100%)] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
      <div className="flex rounded-[10px] bg-slate-950/80 p-1">
        {(['full', 'zones'] as const).map((mode) => <button
          key={mode}
          type="button"
          disabled={mode === 'zones' && datasetOptions.length === 0 && config.intervalMode !== 'zones'}
          className={`flex-1 rounded-[8px] px-3 py-2 text-xs font-medium transition-colors ${config.intervalMode === mode ? 'bg-blue-600 text-white shadow-[0_12px_24px_rgba(37,99,235,0.28)]' : 'text-slate-400 hover:text-slate-200'} disabled:cursor-not-allowed disabled:text-slate-600`}
          onClick={() => updateConfig(props.documentId, {
            intervalMode: mode,
            zoneDatasetName: mode === 'zones' ? zoneDatasetName || null : config.zoneDatasetName,
          }, { refetch: true, silent: true })}
        >
          {mode === 'full' ? 'Full' : 'Zones'}
        </button>)}
      </div>
      <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
        {config.intervalMode === 'full' ? 'Using the full selected depth coverage.' : 'Restricting samples to the selected zonation intervals.'}
      </div>
      {config.intervalMode === 'zones' && (datasetOptions.length > 0 ? <div className="space-y-2">
        <ScopeSearchPicker emptyLabel="Select zone dataset" onChange={(value) => updateConfig(props.documentId, { intervalMode: 'zones', zoneDatasetName: value, zoneNames: [] }, { refetch: true, silent: true })} options={datasetOptions} value={zoneDatasetName} />
        <ScopeInlineMultiSelect emptyLabel="All zones" onSetSelected={(zoneNames) => updateConfig(props.documentId, { intervalMode: 'zones', zoneDatasetName: zoneDatasetName || null, zoneNames }, { refetch: true, silent: true })} options={zoneOptions} selected={config.zoneNames} />
      </div> : <p className="text-xs text-slate-500">No zonation datasets are available in the current histogram selection.</p>)}
    </div>
  </PanelSection>;
}
