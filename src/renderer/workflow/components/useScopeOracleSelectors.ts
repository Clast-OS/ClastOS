import { useMemo } from 'react';
import type { OracleUniverse, ScopeSelection, ScopeRequirement, ScopeReadiness } from '../contracts/scopeV1';

export function useScopeOracleSelectors(
  universe: OracleUniverse | null,
  selection: ScopeSelection,
  requirement: ScopeRequirement | null
) {
  // Zones for the selected zonation dataset
  const selectedZones = useMemo(() => {
    if (!universe || selection.interval.mode !== 'zones' || !selection.interval.zonation_dataset_id) return [];
    return universe.zones.filter(z => selection.interval.zone_ids.includes(z.zone_id));
  }, [universe, selection.interval]);

  // Wells with zones in the selected interval
  const zoneWellIds = useMemo(() => new Set(selectedZones.map(z => z.well_id)), [selectedZones]);

  /**
   * Visible curve groups: satisfies requirement + cross-filtered by selected wells
   * and dataset_name_filter. The "id" is the curve_name — this is what goes into
   * selection.curve_name_filter.
   */
  const visibleCurveGroups = useMemo(() => {
    if (!universe) return [];

    let groups = universe.curve_groups.filter(g => g.satisfies_requirement);

    if (selection.well_ids.length > 0) {
      groups = groups.filter(g =>
        g.instances.some(inst => selection.well_ids.includes(inst.well_id))
      );
    }

    if (selection.dataset_name_filter.length > 0) {
      groups = groups.filter(g =>
        g.instances.some(inst => selection.dataset_name_filter.includes(inst.dataset_name))
      );
    }

    if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0) {
      groups = groups.filter(g =>
        g.instances.some(inst => zoneWellIds.has(inst.well_id))
      );
    }

    return groups.map(g => {
      // Count instances scoped to the current selection context
      let ctx = g.instances;
      if (selection.well_ids.length > 0)
        ctx = ctx.filter(i => selection.well_ids.includes(i.well_id));
      if (selection.dataset_name_filter.length > 0)
        ctx = ctx.filter(i => selection.dataset_name_filter.includes(i.dataset_name));
      if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0)
        ctx = ctx.filter(i => zoneWellIds.has(i.well_id));
      const ctxWells = new Set(ctx.map(i => i.well_id)).size;
      const ctxCount = ctx.length;
      return {
        id: g.curve_name,
        name: g.curve_name,
        satisfies: g.satisfies_requirement,
        meta: `[${g.measurement}] · ${ctxCount} curve${ctxCount !== 1 ? 's' : ''} across ${ctxWells} well${ctxWells !== 1 ? 's' : ''}`,
      };
    });
  }, [universe, selection.well_ids, selection.dataset_name_filter, selection.interval, zoneWellIds]);

  /**
   * Visible dataset groups: satisfies requirement + cross-filtered by selected wells.
   * The "id" is the dataset_name.
   */
  const visibleDatasetGroups = useMemo(() => {
    if (!universe) return [];

    let groups = universe.dataset_groups.filter(g => g.satisfies_requirement);

    if (selection.well_ids.length > 0) {
      groups = groups.filter(g =>
        g.instances.some(inst => selection.well_ids.includes(inst.well_id))
      );
    }

    if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0) {
      groups = groups.filter(g =>
        g.instances.some(inst => zoneWellIds.has(inst.well_id))
      );
    }

    return groups.map(g => {
      let ctx = g.instances;
      if (selection.well_ids.length > 0)
        ctx = ctx.filter(i => selection.well_ids.includes(i.well_id));
      if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0)
        ctx = ctx.filter(i => zoneWellIds.has(i.well_id));
      const ctxWells = new Set(ctx.map(i => i.well_id)).size;
      return {
        id: g.dataset_name,
        name: g.dataset_name,
        satisfies: g.satisfies_requirement,
        meta: `${ctxWells} well${ctxWells !== 1 ? 's' : ''}`,
      };
    });
  }, [universe, selection.well_ids, selection.interval, zoneWellIds]);

  const visibleWells = useMemo(() => {
    if (!universe) return [];

    let wells = universe.wells.filter(w => w.satisfies_requirement);

    if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0) {
      wells = wells.filter(w => zoneWellIds.has(w.well_id));
    }

    return wells.map(w => ({
      id: w.well_id,
      name: w.well_name,
      satisfies: w.satisfies_requirement,
      meta: `${w.operator} · ${w.field}`,
    }));
  }, [universe, selection.interval, zoneWellIds]);

  const readiness = useMemo((): ScopeReadiness => {
    const blockers: string[] = [];
    const warnings: string[] = [];
    const axisLabel = requirement?.value || 'unknown';

    if (!requirement) {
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
  }, [universe, selection, requirement]);

  return { visibleCurveGroups, visibleDatasetGroups, visibleWells, readiness };
}
