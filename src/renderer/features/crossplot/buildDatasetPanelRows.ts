import type { Well } from '../project-browser/types';
import { matchesCurveFilters } from '../../workflow/components/scopeOptionMatchers';
import type { CrossplotConfig } from './types';

const lower = (value: string | null | undefined) => value?.toLowerCase() ?? '';

export function buildDatasetPanelRows(wells: Well[], chart: CrossplotConfig, selectedWholeWellIds: Set<string>) {
  const mnemonics = new Set(
    [chart.xCurve?.curveName, chart.yCurve?.curveName, chart.colorBy === 'curve' ? chart.colorCurve?.curveName : null]
      .filter(Boolean)
      .map((value) => lower(value)),
  );
  const matchesDatasets = (datasets: Well['datasets']) => datasets.some((dataset) => matchesCurveFilters(dataset, mnemonics, new Set(), true));
  const datasetRows = wells.flatMap((well) => selectedWholeWellIds.has(well.well_id) ? [] : well.datasets.map((dataset) => ({
    id: dataset.id,
    meta: well.well_name,
    name: dataset.name,
    satisfies: matchesCurveFilters(dataset, mnemonics, new Set(), true),
  })));
  const wellRows = wells.map((well) => ({
    id: well.well_id,
    meta: `${well.datasets.length} dataset${well.datasets.length === 1 ? '' : 's'}`,
    name: well.well_name,
    satisfies: matchesDatasets(well.datasets),
  }));
  return {
    datasetRows,
    matchingDatasetIds: datasetRows.filter((row) => row.satisfies).map((row) => row.id),
    matchingWellIds: wellRows.filter((row) => row.satisfies).map((row) => row.id),
    wellRows,
  };
}
