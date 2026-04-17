import { useMemo } from 'react';
import type { OracleUniverse, ScopeSelection, ScopeRequirement, ScopeReadiness } from '../contracts/scopeV1';

export function useScopeOracleSelectors(
  universe: OracleUniverse | null,
  selection: ScopeSelection,
  requirement: ScopeRequirement | null
) {
  // Get selected zones for depth filtering
  const selectedZones = useMemo(() => {
    if (!universe || selection.interval.mode !== 'zones' || !selection.interval.zonation_dataset_id) return [];
    return universe.zones.filter(z => selection.interval.zone_ids.includes(z.zone_id));
  }, [universe, selection.interval]);

  // Calculate depth range from selected zones
  const zoneDepthRange = useMemo(() => {
    if (selectedZones.length === 0) return null;
    const tops = selectedZones.map(z => z.top_md);
    const bases = selectedZones.map(z => z.base_md);
    return { min: Math.min(...tops), max: Math.max(...bases) };
  }, [selectedZones]);

  const visibleWells = useMemo(() => {
    if (!universe) return [];
    
    // If curves are selected, filter wells to only those containing any of the selected curves
    if (selection.curve_ids.length > 0) {
      const wellsWithSelectedCurves = new Set<string>();
      universe.curves
        .filter(c => selection.curve_ids.includes(c.curve_id))
        .forEach(c => wellsWithSelectedCurves.add(c.well_id));
      return universe.wells
        .filter(w => wellsWithSelectedCurves.has(w.well_id))
        .map(w => ({
          id: w.well_id,
          name: w.well_name,
          satisfies: w.satisfies_requirement,
          meta: `${w.operator} · ${w.field}`
        }));
    }
    
    // If zones mode is active with a zonation dataset selected
    if (selection.interval.mode === 'zones' && selection.interval.zonation_dataset_id) {
      // If specific zones are selected, filter to wells that have those zones
      if (selection.interval.zone_ids.length > 0 && selectedZones.length > 0) {
        const wellsWithSelectedZones = new Set(selectedZones.map(z => z.well_id));
        return universe.wells
          .filter(w => wellsWithSelectedZones.has(w.well_id))
          .map(w => ({
            id: w.well_id,
            name: w.well_name,
            satisfies: w.satisfies_requirement,
            meta: `${w.operator} · ${w.field}`
          }));
      }
      // No zones selected yet - filter to wells that have the selected zonation dataset
      const wellsWithZonation = new Set<string>();
      universe.zones
        .filter(z => z.zonation_dataset_id === selection.interval.zonation_dataset_id)
        .forEach(z => wellsWithZonation.add(z.well_id));
      return universe.wells
        .filter(w => wellsWithZonation.has(w.well_id))
        .map(w => ({
          id: w.well_id,
          name: w.well_name,
          satisfies: w.satisfies_requirement,
          meta: `${w.operator} · ${w.field}`
        }));
    }
    
    return universe.wells.map(w => ({
      id: w.well_id,
      name: w.well_name,
      satisfies: w.satisfies_requirement,
      meta: `${w.operator} · ${w.field}`
    }));
  }, [universe, selection.interval, zoneDepthRange, selectedZones, selection.curve_ids, selection.interval.zonation_dataset_id]);

const visibleDatasets = useMemo(() => {
    if (!universe) return [];
    
    // Filter datasets to only those for selected wells
    let datasets = universe.datasets
      .filter(d => selection.well_ids.includes(d.well_id));
    
    // If curves are selected, also filter datasets to only those containing selected curves
    if (selection.curve_ids.length > 0) {
      const selectedDatasetIds = new Set(
        universe.curves
          .filter(c => selection.curve_ids.includes(c.curve_id))
          .map(c => c.dataset_id)
      );
      datasets = datasets.filter(d => selectedDatasetIds.has(d.dataset_id));
    }
    
    // If zones mode, also filter by zone depth overlap
    if (selection.interval.mode === 'zones' && zoneDepthRange && selection.interval.zone_ids.length > 0) {
      datasets = datasets.filter(d => {
        const datasetCurves = universe.curves.filter(c => c.dataset_id === d.dataset_id);
        return datasetCurves.some(c => 
          selectedZones.some(z => z.well_id === c.well_id)
        );
      });
    }
    
    return datasets.map(d => ({
      id: d.dataset_id,
      name: d.dataset_name,
      satisfies: d.satisfies_requirement,
      meta: `Well: ${d.well_id}`
    }));
  }, [universe, selection.well_ids, selection.interval, zoneDepthRange, selection.curve_ids]);

  const visibleCurves = useMemo(() => {
    if (!universe) return [];
    
    let curves = universe.curves
      .filter(c => selection.dataset_ids.includes(c.dataset_id));
    
    // If zones mode, filter curves to those in selected zones
    if (selection.interval.mode === 'zones' && selectedZones.length > 0 && selection.interval.zone_ids.length > 0) {
      curves = curves.filter(c => {
        return selectedZones.some(z => {
          // Check if curve's well matches zone's well and there's depth overlap
          return z.well_id === c.well_id;
        });
      });
    }
    
    return curves.map(c => ({
      id: c.curve_id,
      name: c.curve_name,
      satisfies: c.satisfies_requirement,
      meta: `[${c.measurement}] · ${c.point_count.toLocaleString()} pts`
    }));
  }, [universe, selection.dataset_ids, selection.interval, selectedZones]);

  const readiness = useMemo((): ScopeReadiness => {
    const blockers: string[] = [];
    const warnings: string[] = [];
    const reqValue = requirement?.value || 'unknown';
    const axisLabel = requirement?.axis === 'measurement' ? reqValue : reqValue;

    if (!requirement) {
      blockers.push('NO_REQUIREMENTS_SET');
      return { status: 'blocked', blockers, warnings };
    }

    if (!universe) {
        return { status: 'blocked', blockers: ['UNIVERSE_STALE'], warnings };
    }

    if (universe.stats.matching_curves === 0) {
      blockers.push(`No curves have ${axisLabel} — import data or edit curve measurement`);
    }

    if (selection.well_ids.length === 0) blockers.push('NO_WELLS_SELECTED');
    if (selection.dataset_ids.length === 0) blockers.push('NO_DATASETS_SELECTED');
    if (selection.curve_ids.length === 0) blockers.push('NO_CURVES_SELECTED');

    if (selection.well_ids.length > 0) {
        const selectedWells = universe.wells.filter(w => selection.well_ids.includes(w.well_id));
        const nonMatchingWells = selectedWells.filter(w => !w.satisfies_requirement);
        if (nonMatchingWells.length === selectedWells.length) {
            blockers.push(`None of the selected wells have ${axisLabel}`);
        } else if (nonMatchingWells.length > 0) {
            warnings.push(`${nonMatchingWells.length} selected well(s) don't have ${axisLabel} — they'll be skipped`);
        }
    }

    if (selection.dataset_ids.length > 0) {
        const selectedDatasets = universe.datasets.filter(d => selection.dataset_ids.includes(d.dataset_id));
        const nonMatchingDatasets = selectedDatasets.filter(d => !d.satisfies_requirement);
        if (nonMatchingDatasets.length === selectedDatasets.length) {
            blockers.push(`None of the selected datasets have ${axisLabel}`);
        } else if (nonMatchingDatasets.length > 0) {
            warnings.push(`${nonMatchingDatasets.length} selected dataset(s) don't have ${axisLabel} — they'll be skipped`);
        }
    }

    if (selection.curve_ids.length > 0) {
        const selectedCurves = universe.curves.filter(c => selection.curve_ids.includes(c.curve_id));
        const nonMatchingCurves = selectedCurves.filter(c => !c.satisfies_requirement);
        if (nonMatchingCurves.length === selectedCurves.length) {
            blockers.push(`None of the selected curves have ${axisLabel}`);
        } else if (nonMatchingCurves.length > 0) {
            warnings.push(`${nonMatchingCurves.length} selected curve(s) don't have ${axisLabel} — they'll be skipped`);
        }
    }

    if (selection.interval.mode === 'full_dataset') {
        warnings.push('Interval defaulted to full dataset — confirm or switch to zones');
    }

    if (selection.interval.mode === 'zones') {
        if (!selection.interval.zonation_dataset_id) {
            blockers.push('ZONES_REQUESTED_BUT_NO_ZONATION_DATASET');
        } else if (selection.interval.zone_ids.length === 0) {
            blockers.push('Select at least one zone');
        } else {
            const selectedZones = universe.zones.filter(z => selection.interval.zone_ids.includes(z.zone_id));
            const nonMatchingZones = selectedZones.filter(z => !z.satisfies_requirement);
            if (nonMatchingZones.length === selectedZones.length) {
                blockers.push(`None of the selected zones have ${axisLabel} data`);
            } else if (nonMatchingZones.length > 0) {
                warnings.push(`${nonMatchingZones.length} selected zone(s) lack ${axisLabel} data — they'll be skipped`);
            }
        }
    }

    const status = blockers.length > 0 ? 'blocked' : warnings.length > 0 ? 'warning' : 'ready';
    return { status, blockers, warnings };
  }, [universe, selection, requirement]);

  return { visibleWells, visibleDatasets, visibleCurves, readiness };
}
