import type { Well } from '../project-browser/types';
import { matchesCurveFilters } from '../workflow/editor/components/scopeOptionMatchers';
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
  const matchingDatasetEntryIds = new Set(visibleEntries(allEntries, 'dataset').map((entry) => entry.dataset.id));
  const matchingWellIds = new Set(visibleEntries(allEntries, 'well').map((entry) => entry.well.well_id));
  const datasetRows = [...allEntries.reduce((map, entry) => {
    const row = map.get(entry.dataset.name) ?? { datasetIds: [] as string[], id: entry.dataset.name, name: entry.dataset.name, wellNames: [] as string[] };
    row.datasetIds.push(entry.dataset.id);
    if (!row.wellNames.includes(entry.well.well_name)) row.wellNames.push(entry.well.well_name);
    map.set(entry.dataset.name, row);
    return map;
  }, new Map<string, { datasetIds: string[]; id: string; name: string; wellNames: string[] }>()).values()].map((row) => ({
    ...row,
    meta: row.wellNames.length === 1 ? row.wellNames[0] : `${row.wellNames.length} wells`,
    satisfies: row.datasetIds.some((datasetId) => matchingDatasetEntryIds.has(datasetId)),
  }));
  const wellRows = wells.map((well) => ({
    id: well.well_id,
    meta: `${well.datasets.length} dataset${well.datasets.length === 1 ? '' : 's'}`,
    name: well.well_name,
    satisfies: matchingWellIds.has(well.well_id),
  }));
  return {
    datasetRows,
    matchingDatasetIds: datasetRows.filter((row) => row.satisfies).map((row) => row.id),
    matchingWellIds: [...matchingWellIds],
    wellRows,
  };
}
