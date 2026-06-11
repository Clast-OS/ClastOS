import { Bookmark, Plus } from 'lucide-react';

import { FilterRow } from '../../../crossplot/components/panels/FilterRow';
import { PanelSection } from '../../../crossplot/components/panels/PanelSection';
import { createFilter } from '../../../crossplot/components/panels/createFilter';
import { getAll } from '../../../crossplot/filters';
import { selectedCrossplotIds } from '../../../crossplot/selectedCrossplotIds';
import { useHistogramStore } from '../../histogramStore';

export function HistogramFiltersPanel(props: { documentId: string }) {
  const document = useHistogramStore((state) => state.documents[props.documentId]);
  const addFilter = useHistogramStore((state) => state.addFilter);
  const removeFilter = useHistogramStore((state) => state.removeFilter);
  const updateFilter = useHistogramStore((state) => state.updateFilter);
  const fetchData = useHistogramStore((state) => state.fetchData);
  const config = document?.config;
  if (!config) return null;
  const ids = selectedCrossplotIds(config.datasets);
  const activeCount = config.filters.filter((filter) => filter.enabled).length;
  return <PanelSection title="Filters" badge={activeCount > 0 ? `${activeCount} active` : undefined}>
    <div className="space-y-1.5">
      <div className="group/presets relative mb-1 flex justify-end">
        <button className="flex cursor-pointer items-center gap-1 text-[10px] text-purple-400 transition-colors hover:text-purple-300">
          <Bookmark className="h-3 w-3" /> Presets
        </button>
        <div className="pointer-events-none absolute right-0 top-full z-50 mt-1 w-48 rounded-md border border-slate-700 bg-surface opacity-0 shadow-xl transition-opacity group-hover/presets:pointer-events-auto group-hover/presets:opacity-100">
          <div className="border-b border-slate-700 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Saved Filters</div>
          <div className="px-3 py-2 text-xs text-slate-500">Histogram uses the same filter contracts as crossplot.</div>
        </div>
      </div>
      {config.filters.map((filter) => <FilterRow
        key={filter.filterId}
        activeChartId={props.documentId}
        datasetIds={ids.datasetIds}
        filter={filter}
        removeFilter={(documentId, filterId) => {
          removeFilter(documentId, filterId);
          void fetchData(documentId, { silent: true });
        }}
        updateFilter={(documentId, filterId, updates) => {
          updateFilter(documentId, filterId, updates);
          void fetchData(documentId, { silent: true });
        }}
        wellIds={ids.wellIds}
      />)}
      {config.filters.length === 0 && <div className="px-1 py-1 text-xs italic text-slate-500">No active filters.</div>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {getAll().filter((item) => item.menu).map((item) => <button
          key={item.id}
          onClick={() => {
            addFilter(props.documentId, createFilter(item.id as never, null));
            void fetchData(props.documentId, { silent: true });
          }}
          className="cursor-pointer rounded border border-slate-700 bg-surface px-2 py-1 text-[10px] text-slate-300 transition-colors hover:border-slate-500"
        >
          {item.label}
        </button>)}
      </div>
      <button
        onClick={() => {
          addFilter(props.documentId, createFilter('curve_expression', null));
          void fetchData(props.documentId, { silent: true });
        }}
        className="mt-2 flex cursor-pointer items-center gap-1 text-[10px] text-purple-400 transition-colors hover:text-purple-300"
      >
        <Plus className="h-3 w-3" /> Add expression filter
      </button>
    </div>
  </PanelSection>;
}
