import { useMemo } from 'react';
import type { OracleUniverse, ScopeSelection, ScopeRequirement, ScopeReadiness } from '../contracts/scopeV1';

export function useScopeOracleSelectors(
  universe: OracleUniverse | null,
  selection: ScopeSelection,
  requirement: ScopeRequirement | null,
  requirements: ScopeRequirement[] = [],
  isConnected = false,
) {
  // Zones for the selected zonation dataset
  const selectedZones = useMemo(() => {
    if (!universe || selection.interval.mode !== 'zones' || !selection.interval.zonation_dataset_id) return [];
    return universe.zones.filter(z => selection.interval.zone_ids.includes(z.zone_id));
  }, [universe, selection.interval]);

  // Wells with zones in the selected interval
  const zoneWellIds = useMemo(() => new Set(selectedZones.map(z => z.well_id)), [selectedZones]);
  const allCurveInstances = useMemo(() => {
    if (!universe) return [];
    // All instances across every curve group (matching or not). EntityPanel
    // dims non-matching rows itself behind its "All" toggle, so the variable
    // inventory of the filtered wells stays visible instead of shrinking to
    // the current requirement's matches.
    return universe.curve_groups
      .flatMap(g => g.instances.map(inst => ({ ...inst, curve_name: g.curve_name, measurement: g.measurement })));
  }, [universe]);
  const filterInstances = useMemo(() => {
    return (skip: 'curve' | 'dataset' | 'well') => allCurveInstances.filter(inst => {
      if (skip !== 'well' && selection.well_ids.length > 0 && !selection.well_ids.includes(inst.well_id)) return false;
      if (skip !== 'dataset' && selection.dataset_name_filter.length > 0 && !selection.dataset_name_filter.includes(inst.dataset_name)) return false;
      if (skip !== 'curve' && selection.curve_name_filter.length > 0 && !selection.curve_name_filter.includes(inst.curve_name)) return false;
      if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0 && !zoneWellIds.has(inst.well_id)) return false;
      return true;
    });
  }, [allCurveInstances, selection.curve_name_filter, selection.dataset_name_filter, selection.interval, selection.well_ids, zoneWellIds]);

  /**
   * Visible curve groups: every variable present in the cross-filtered wells
   * and datasets, with satisfies_requirement preserved per group so matching
   * rows stay checked and the rest show dimmed behind "All".
   * The "id" is the curve_name — this is what goes into
   * selection.curve_name_filter.
   */
  const visibleCurveGroups = useMemo(() => {
    if (!universe) return [];
    return universe.curve_groups
      .flatMap(g => {
      const ctx = filterInstances('curve').filter(i => i.curve_name === g.curve_name);
      if (ctx.length === 0) return [];
      const ctxWells = new Set(ctx.map(i => i.well_id)).size;
      return [{
        id: g.curve_name,
        name: g.curve_name,
        satisfies: g.satisfies_requirement,
        meta: `[${g.measurement}] · ${ctx.length} curve${ctx.length !== 1 ? 's' : ''} across ${ctxWells} well${ctxWells !== 1 ? 's' : ''}`,
      }];
    });
  }, [filterInstances, universe]);

  /**
   * Visible dataset groups: every dataset present in the cross-filtered wells,
   * with satisfies_requirement preserved per group.
   * The "id" is the dataset_name.
   */
  const visibleDatasetGroups = useMemo(() => {
    if (!universe) return [];
    return universe.dataset_groups
      .flatMap(g => {
      const ctx = filterInstances('dataset').filter(i => i.dataset_name === g.dataset_name);
      if (ctx.length === 0) return [];
      const ctxWells = new Set(ctx.map(i => i.well_id)).size;
      return [{
        id: g.dataset_name,
        name: g.dataset_name,
        satisfies: g.satisfies_requirement,
        meta: `${ctxWells} well${ctxWells !== 1 ? 's' : ''}`,
      }];
    });
  }, [filterInstances, universe]);

  const visibleWells = useMemo(() => {
    if (!universe) return [];
    const visibleWellIds = new Set(filterInstances('well').map(inst => inst.well_id));
    return universe.wells
      .filter(w => visibleWellIds.has(w.well_id))
      .map(w => ({
        id: w.well_id,
        name: w.well_name,
        satisfies: w.satisfies_requirement,
        meta: `${w.operator} · ${w.field}`,
      }));
  }, [filterInstances, universe]);

  const readiness = useMemo((): ScopeReadiness => {
    const blockers: string[] = [];
    const warnings: string[] = [];
    // Connected with zero requirements (agnostic downstream): whole-database
    // scope. Never blocked for lack of requirements — the inventory is the pool.
    const wholeDatabase = isConnected && !requirement && requirements.length === 0;
    const axisLabel = requirement?.value || (wholeDatabase ? 'database' : 'unknown');

    if (!requirement && !wholeDatabase) {
      blockers.push('NO_REQUIREMENTS_SET');
      return { status: 'blocked', blockers, warnings };
    }

    if (!universe) {
      return { status: 'blocked', blockers: ['UNIVERSE_STALE'], warnings };
    }

    if (universe.stats.matching_curve_groups === 0) {
      blockers.push(`No curves have ${axisLabel} — import data or edit curve measurement`);
    }

    if (selection.well_ids.length === 0) blockers.push('NO_WELLS_SELECTED');
    if (selection.dataset_name_filter.length === 0) blockers.push('NO_DATASETS_SELECTED');
    if (selection.curve_name_filter.length === 0) blockers.push('NO_CURVES_SELECTED');

    // Warn if selected wells don't all have matching curves
    if (selection.well_ids.length > 0) {
      const selectedWells = universe.wells.filter(w => selection.well_ids.includes(w.well_id));
      const nonMatching = selectedWells.filter(w => !w.satisfies_requirement);
      if (nonMatching.length === selectedWells.length) {
        blockers.push(`None of the selected wells have ${axisLabel}`);
      } else if (nonMatching.length > 0) {
        warnings.push(`${nonMatching.length} selected well(s) don't have ${axisLabel} — they'll be skipped`);
      }
    }

    if (selection.interval.mode === 'zones') {
      if (!selection.interval.zonation_dataset_id) {
        blockers.push('ZONES_REQUESTED_BUT_NO_ZONATION_DATASET');
      } else if (selection.interval.zone_ids.length === 0) {
        blockers.push('Select at least one zone');
      } else {
        const zones = universe.zones.filter(z => selection.interval.zone_ids.includes(z.zone_id));
        const nonMatching = zones.filter(z => !z.satisfies_requirement);
        if (nonMatching.length === zones.length) {
          blockers.push(`None of the selected zones have ${axisLabel} data`);
        } else if (nonMatching.length > 0) {
          warnings.push(`${nonMatching.length} selected zone(s) lack ${axisLabel} data — they'll be skipped`);
        }
      }
    }

    const status = blockers.length > 0 ? 'blocked' : warnings.length > 0 ? 'warning' : 'ready';
    return { status, blockers, warnings };
  }, [universe, selection, requirement, requirements, isConnected]);

  return { visibleCurveGroups, visibleDatasetGroups, visibleWells, readiness };
}
