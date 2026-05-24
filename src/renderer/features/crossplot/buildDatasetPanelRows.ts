import type { Well } from '../project-browser/types';
import { matchesCurveFilters } from '../../workflow/components/scopeOptionMatchers';
import type { CrossplotConfig } from './types';

const lower = (value: string | null | undefined) => value?.toLowerCase() ?? '';

export function buildDatasetPanelRows(
  wells: Well[],
  chart: CrossplotConfig,
  selectedWholeWellIds: Set<string>,
  selectedDatasetIds: Set<string>,
) {
  const mnemonics = new Set(
    [chart.xCurve?.curveName, chart.yCurve?.curveName, chart.colorBy === 'curve' ? chart.colorCurve?.curveName : null]
      .filter(Boolean)
      .map((value) => lower(value)),
  );
  if (mnemonics.size === 0) {
    return { datasetRows: [], matchingDatasetIds: [], matchingWellIds: [], wellRows: [] };
  }
  const allEntries = wells.flatMap((well) => well.datasets.map((dataset) => ({
    dataset,
    satisfiesRequirement: matchesCurveFilters(dataset, mnemonics, new Set(), true),
    well,
  })));
  const visibleEntries = (entries: typeof allEntries, skip: 'dataset' | 'well') => entries.filter((entry) => {
    if (!entry.satisfiesRequirement) return false;
    if (skip !== 'well' && selectedWholeWellIds.size > 0 && !selectedWholeWellIds.has(entry.well.well_id)) return false;
    if (skip !== 'dataset' && selectedDatasetIds.size > 0 && !selectedDatasetIds.has(entry.dataset.id)) return false;
    return true;
  });
  const matchingDatasetIds = new Set(visibleEntries(allEntries, 'dataset').map((entry) => entry.dataset.id));
  const matchingWellIds = new Set(visibleEntries(allEntries, 'well').map((entry) => entry.well.well_id));
  const datasetRows = allEntries.map((entry) => ({
    id: entry.dataset.id,
    meta: entry.well.well_name,
    name: entry.dataset.name,
    satisfies: matchingDatasetIds.has(entry.dataset.id),
  }));
  const wellRows = wells.map((well) => ({
    id: well.well_id,
    meta: `${well.datasets.length} dataset${well.datasets.length === 1 ? '' : 's'}`,
    name: well.well_name,
    satisfies: matchingWellIds.has(well.well_id),
  }));
  return {
    datasetRows,
    matchingDatasetIds: [...matchingDatasetIds],
    matchingWellIds: [...matchingWellIds],
    wellRows,
  };
}
