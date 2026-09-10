import { Database, Plus } from 'lucide-react';

interface WellOption {
  well_id: string;
  well_name: string;
}

interface WellPickerProps {
  activeDatasets: number;
  addWell: (well: WellOption) => void;
  availableWells?: WellOption[];
  wells?: WellOption[];
}

export function WellPicker({
  activeDatasets,
  addWell,
  availableWells = [],
  wells = [],
}: WellPickerProps) {
  if (activeDatasets === 0) {
    if (wells.length === 0) {
      return <p className="px-1 py-1 text-xs italic text-slate-500">No project open. Open a project first.</p>;
    }
    return (
      <div className="space-y-1">
        <p className="mb-2 px-1 text-[10px] text-slate-500">Click a well to add it to this crossplot:</p>
        <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
          {wells.map((well) => (
            <button key={well.well_id} onClick={() => addWell(well)} className="flex w-full items-center gap-2 rounded border border-transparent px-2 py-1.5 text-left text-xs text-slate-300 transition-colors hover:border-slate-700 hover:bg-slate-800 hover:text-white">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
              <span className="truncate">{well.well_name}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (availableWells.length === 0) return null;
  return (
    <div className="space-y-1.5 border-t border-slate-800/50 pt-2">
      <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        <Database className="h-3 w-3" /> Wells
      </div>
      <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
        {availableWells.map((well) => (
          <div key={well.well_id} className="group flex items-center gap-2 rounded border border-transparent bg-base p-1.5 text-xs transition-all hover:border-slate-700 hover:bg-slate-800/50">
            <span className="flex-1 truncate text-slate-400 group-hover:text-slate-200">{well.well_name}</span>
            <button onClick={() => addWell(well)} className="cursor-pointer p-1 text-slate-600 transition-colors hover:text-purple-400" title="Add well to Crossplot">
              <Plus className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
