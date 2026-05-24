import { Database, Plus } from 'lucide-react';

export function ProjectDatasetPicker(props: { addDataset: (datasetId: string) => void; datasets: { datasetId: string; datasetName: string; wellId: string; wellName: string; }[]; }) {
  if (props.datasets.length === 0) return null;
  return (
    <div className="space-y-1.5 pt-2 border-t border-slate-800/50">
      <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        <Database className="w-3 h-3" /> Datasets
      </div>
      <div className="max-h-40 space-y-1 overflow-y-auto pr-1 custom-scrollbar">
        {props.datasets.map((dataset) => (
          <div key={dataset.datasetId} className="group flex items-center gap-2 rounded border border-transparent bg-base p-1.5 text-xs transition-all hover:border-slate-700 hover:bg-slate-800/50">
            <div className="min-w-0 flex-1">
              <div className="truncate text-slate-300 group-hover:text-slate-100">{dataset.datasetName}</div>
              <div className="truncate text-[10px] text-slate-500">{dataset.wellName}</div>
            </div>
            <button onClick={() => props.addDataset(dataset.datasetId)} className="cursor-pointer p-1 text-slate-600 transition-colors hover:text-purple-400" title="Add dataset to Crossplot">
              <Plus className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
