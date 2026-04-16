import { useMemo } from 'react';
import type { OracleUniverse, ScopeSelection, ScopeRequirement, ScopeReadiness } from '../contracts/scopeV1';

export function useScopeOracleSelectors(
  universe: OracleUniverse | null,
  selection: ScopeSelection,
  requirement: ScopeRequirement | null
) {
  const visibleWells = useMemo(() => {
    if (!universe) return [];
    return universe.wells.map(w => ({
      id: w.well_id,
      name: w.well_name,
      satisfies: w.satisfies_requirement,
      meta: `${w.operator} · ${w.field}`
    }));
  }, [universe]);

  const visibleDatasets = useMemo(() => {
    if (!universe) return [];
    // Cross-filter: only show datasets for selected wells
    return universe.datasets
      .filter(d => selection.well_ids.includes(d.well_id))
      .map(d => ({
        id: d.dataset_id,
        name: d.dataset_name,
        satisfies: d.satisfies_requirement,
        meta: `Well: ${universe.wells.find(w => w.well_id === d.well_id)?.well_name || d.well_id}`
      }));
  }, [universe, selection.well_ids]);

  const visibleCurves = useMemo(() => {
    if (!universe) return [];
    // Cross-filter: only show curves for selected datasets
    return universe.curves
      .filter(c => selection.dataset_ids.includes(c.dataset_id))
      .map(c => ({
        id: c.curve_id,
        name: c.curve_name,
        satisfies: c.satisfies_requirement,
        meta: `[${c.measurement}] · ${c.point_count.toLocaleString()} pts`
      }));
  }, [universe, selection.dataset_ids]);

  const readiness = useMemo((): ScopeReadiness => {
    const blockers: string[] = [];
    const warnings: string[] = [];

    if (!requirement) {
      blockers.push('NO_REQUIREMENTS_SET');
      return { status: 'blocked', blockers, warnings };
    }

    if (!universe) {
        return { status: 'blocked', blockers: ['UNIVERSE_STALE'], warnings };
    }

    if (universe.stats.matching_curves === 0) {
      blockers.push('REQUIREMENT_UNSATISFIABLE_IN_PROJECT');
    }

    if (selection.well_ids.length === 0) blockers.push('NO_WELLS_SELECTED');
    if (selection.dataset_ids.length === 0) blockers.push('NO_DATASETS_SELECTED');
    if (selection.curve_ids.length === 0) blockers.push('NO_CURVES_SELECTED');

    if (selection.well_ids.length > 0) {
        const selectedWells = universe.wells.filter(w => selection.well_ids.includes(w.well_id));
        if (selectedWells.every(w => !w.satisfies_requirement)) {
            blockers.push('SELECTED_WELLS_LACK_REQUIREMENT');
        } else if (selectedWells.some(w => !w.satisfies_requirement)) {
            warnings.push('SELECTION_INCLUDES_NON_MATCHING_WELLS');
        }
    }

    if (selection.dataset_ids.length > 0) {
        const selectedDatasets = universe.datasets.filter(d => selection.dataset_ids.includes(d.dataset_id));
        if (selectedDatasets.every(d => !d.satisfies_requirement)) {
            blockers.push('SELECTED_DATASETS_LACK_REQUIREMENT');
        } else if (selectedDatasets.some(d => !d.satisfies_requirement)) {
            warnings.push('SELECTION_INCLUDES_NON_MATCHING_DATASETS');
        }
    }

    if (selection.curve_ids.length > 0) {
        const selectedCurves = universe.curves.filter(c => selection.curve_ids.includes(c.curve_id));
        if (selectedCurves.every(c => !c.satisfies_requirement)) {
            blockers.push('SELECTED_CURVES_LACK_REQUIREMENT');
        } else if (selectedCurves.some(c => !c.satisfies_requirement)) {
            warnings.push('SELECTION_INCLUDES_NON_MATCHING_CURVES');
        }
    }

    if (selection.interval.mode === 'full_dataset') {
        warnings.push('INTERVAL_DEFAULTED_TO_FULL_DATASET');
    }

    if (selection.interval.mode === 'zones') {
        if (!selection.interval.zonation_dataset_id) {
            blockers.push('ZONES_REQUESTED_BUT_NO_ZONATION_DATASET');
        } else if (selection.interval.zone_ids.length === 0) {
            blockers.push('ZONES_REQUESTED_BUT_NONE_SELECTED');
        } else {
            const selectedZones = universe.zones.filter(z => selection.interval.zone_ids.includes(z.zone_id));
            if (selectedZones.every(z => !z.satisfies_requirement)) {
                blockers.push('ALL_SELECTED_ZONES_LACK_REQUIREMENT');
            } else if (selectedZones.some(z => !z.satisfies_requirement)) {
                warnings.push('SELECTION_INCLUDES_NON_MATCHING_ZONES');
            }
        }
    }

    const status = blockers.length > 0 ? 'blocked' : warnings.length > 0 ? 'warning' : 'ready';
    return { status, blockers, warnings };
  }, [universe, selection, requirement]);

  return { visibleWells, visibleDatasets, visibleCurves, readiness };
}
