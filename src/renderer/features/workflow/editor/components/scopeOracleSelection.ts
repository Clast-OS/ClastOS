import type { OracleUniverse, ScopeSelection } from '../contracts/scopeV1';

export const DEFAULT_SELECTION: ScopeSelection = {
  well_ids: [],
  dataset_name_filter: [],
  curve_name_filter: [],
  interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
};

export function coerceSelection(raw: unknown): ScopeSelection {
  if (!raw || typeof raw !== 'object') return DEFAULT_SELECTION;
  const selection = raw as Record<string, unknown>;
  return {
    well_ids: Array.isArray(selection.well_ids) ? (selection.well_ids as string[]) : [],
    dataset_name_filter: Array.isArray(selection.dataset_name_filter)
      ? (selection.dataset_name_filter as string[])
      : [],
    curve_name_filter: Array.isArray(selection.curve_name_filter)
      ? (selection.curve_name_filter as string[])
      : [],
    interval: selection.interval && typeof selection.interval === 'object'
      ? (selection.interval as ScopeSelection['interval'])
      : DEFAULT_SELECTION.interval,
  };
}

export function seedSelection(universe: OracleUniverse): ScopeSelection {
  return {
    well_ids: universe.wells.filter((item) => item.satisfies_requirement).map((item) => item.well_id),
    dataset_name_filter: universe.dataset_groups.filter((item) => item.satisfies_requirement).map((item) => item.dataset_name),
    curve_name_filter: universe.curve_groups.filter((item) => item.satisfies_requirement).map((item) => item.curve_name),
    interval: DEFAULT_SELECTION.interval,
  };
}

export function sameSelection(left: ScopeSelection, right: ScopeSelection) {
  return JSON.stringify(left) === JSON.stringify(right);
}
