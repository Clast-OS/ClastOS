import { Check, X } from 'lucide-react'
import { useState, useMemo } from 'react'
import type { AnnotatedZone, ScopeIntervalSelection } from '../contracts/scopeV1'

interface Props {
  selection: ScopeIntervalSelection;
  zones: AnnotatedZone[];
  onUpdate: (patch: Partial<ScopeIntervalSelection>) => void;
  wellNames: Record<string, string>;
}

interface Props {
  selection: ScopeIntervalSelection;
  zones: AnnotatedZone[];
  onUpdate: (patch: Partial<ScopeIntervalSelection>) => void;
  wellNames: Record<string, string>;
  selectedWellIds?: string[];
}

export function IntervalSelector({ selection, zones, onUpdate, wellNames, selectedWellIds = [] }: Props) {
  const [showNonMatching, setShowNonMatching] = useState(false);
  
  // Filter zonation datasets to only those from selected wells
  const zonationDatasets = useMemo(() => {
    const dsMap: Record<string, { id: string; name: string; wellId: string }> = {};
    const relevantZones = selectedWellIds.length > 0
      ? zones.filter(z => selectedWellIds.includes(z.well_id))
      : zones;
    relevantZones.forEach(z => {
      dsMap[z.zonation_dataset_id] = {
        id: z.zonation_dataset_id,
        name: z.zonation_dataset_name,
        wellId: z.well_id,
      };
    });
    return Object.values(dsMap);
  }, [zones, selectedWellIds]);
  
  const currentZones = zones.filter((z) => z.zonation_dataset_id === selection.zonation_dataset_id);
  const visibleZones = showNonMatching ? currentZones : currentZones.filter((z) => z.satisfies_requirement);

  return (
    <div className="flex flex-col border border-slate-800 rounded overflow-hidden">
      <div className="bg-slate-800/50 p-2 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Interval
        </span>
        <div className="flex bg-slate-900 rounded p-0.5">
          <button
            onClick={() => onUpdate({ mode: 'full_dataset' })}
            className={`px-2 py-0.5 rounded text-[9px] font-medium transition-colors ${
              selection.mode === 'full_dataset'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-400'
            }`}
          >
            Full
          </button>
          <button
            onClick={() => onUpdate({ mode: 'zones' })}
            className={`px-2 py-0.5 rounded text-[9px] font-medium transition-colors ${
              selection.mode === 'zones'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-400'
            }`}
          >
            Zones
          </button>
        </div>
      </div>

      {selection.mode === 'zones' && (
        <div className="flex flex-col bg-slate-900/30">
          <div className="p-2 border-b border-slate-800/50 space-y-2">
            {zonationDatasets.length === 0 && (
              <div className="p-2 text-[9px] text-amber-500 border border-amber-800/40 rounded bg-amber-900/10">
                No zonation datasets found for the selected wells. Deselect wells or switch to Full interval.
              </div>
            )}
            <select
              value={selection.zonation_dataset_id ?? ''}
              onChange={(e) => onUpdate({ zonation_dataset_id: e.target.value, zone_ids: [] })}
              className="w-full bg-slate-800 border border-slate-700 text-slate-300 text-[10px] p-1 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
              disabled={zonationDatasets.length === 0}
            >
              <option value="">-- Select Zonation Dataset --</option>
              {zonationDatasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {wellNames[ds.wellId] || ds.wellId.slice(0, 8)} — {ds.name}
                </option>
              ))}
            </select>
            
            {selection.zonation_dataset_id && (
              <div className="flex items-center justify-between">
                 <span className="text-[9px] text-slate-500">
                    {selection.zone_ids.length} / {currentZones.filter(z => z.satisfies_requirement).length} zones
                 </span>
                 <button
                  onClick={() => setShowNonMatching(!showNonMatching)}
                  className={`text-[9px] px-1.5 py-0.5 rounded border transition-colors ${
                    showNonMatching
                      ? 'bg-slate-700 border-slate-600 text-slate-300'
                      : 'border-slate-700 text-slate-500 hover:text-slate-400'
                  }`}
                >
                  {showNonMatching ? 'All' : 'Match'}
                </button>
              </div>
            )}
          </div>

          <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/50">
            {visibleZones.map((zone) => (
              <div
                key={zone.zone_id}
                onClick={() => {
                   const next = selection.zone_ids.includes(zone.zone_id)
                    ? selection.zone_ids.filter((id) => id !== zone.zone_id)
                    : [...selection.zone_ids, zone.zone_id];
                  onUpdate({ zone_ids: next });
                }}
                className={`flex items-center gap-2 p-1.5 hover:bg-slate-800/30 cursor-pointer group ${
                  !zone.satisfies_requirement ? 'opacity-50' : ''
                }`}
              >
                <div
                  className={`flex h-3 w-3 items-center justify-center rounded border transition-colors ${
                    selection.zone_ids.includes(zone.zone_id)
                      ? 'bg-blue-500 border-blue-500 text-white'
                      : 'border-slate-700 group-hover:border-slate-500'
                  }`}
                >
                  {selection.zone_ids.includes(zone.zone_id) && <Check size={10} strokeWidth={4} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-slate-300 truncate font-medium">
                      {zone.zone_name}
                    </span>
                    {zone.satisfies_requirement ? (
                      <div className="flex h-3 w-3 items-center justify-center rounded-full bg-green-500/10 text-green-500 border border-green-500/20 flex-shrink-0">
                        <Check size={8} strokeWidth={4} />
                      </div>
                    ) : (
                      <div className="flex h-3 w-3 items-center justify-center rounded-full bg-slate-800 text-slate-600 flex-shrink-0">
                        <X size={8} strokeWidth={4} />
                      </div>
                    )}
                  </div>
                  <p className="text-[9px] text-slate-500">
                    {zone.top_md} - {zone.base_md} m · {zone.overlapping_curve_ids.length} overlaps
                  </p>
                </div>
              </div>
            ))}
            {selection.zonation_dataset_id && visibleZones.length === 0 && (
              <div className="p-4 text-center">
                <p className="text-[10px] text-slate-600 italic">No {showNonMatching ? 'zones' : 'matching zones'}.</p>
              </div>
            )}
            {!selection.zonation_dataset_id && (
               <div className="p-4 text-center">
                <p className="text-[10px] text-slate-600 italic">Please select a zonation dataset.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
