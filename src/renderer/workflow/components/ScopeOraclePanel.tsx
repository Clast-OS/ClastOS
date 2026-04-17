import { useState, useEffect, useCallback, useMemo } from 'react';
import { useWorkflowStore } from '../../stores/workflowStore';
import { RequirementStrip } from './RequirementStrip';
import { StatsBar } from './StatsBar';
import { EntityPanel } from './EntityPanel';
import { IntervalSelector } from './IntervalSelector';
import { ReadinessCard } from './ReadinessCard';
import { useScopeOracleSelectors } from './useScopeOracleSelectors';
import { useScopeOracleEffects } from './useScopeOracleEffects';
import { getNodeByType } from '../nodes';
import type { OracleUniverse, ScopeSelection, ScopeRequirement } from '../contracts/scopeV1';

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

const DEFAULT_SELECTION: ScopeSelection = {
  well_ids: [],
  dataset_ids: [],
  curve_ids: [],
  interval: {
    mode: 'full_dataset',
    zonation_dataset_id: null,
    zone_ids: [],
  },
};

export function ScopeOraclePanel({ workflowId, nodeId, config }: Props) {
  const updateNodeOutputs = useWorkflowStore((state) => state.updateNodeOutputs);
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig);
  const edges = useWorkflowStore((s) => s.getActiveWorkflow()?.edges || []);
  const nodes = useWorkflowStore((s) => s.getActiveWorkflow()?.nodes || []);

  // Initialize selection from config (persisted state)
  const [requirement, setRequirement] = useState<ScopeRequirement | null>(
    config.requirement as ScopeRequirement | null || null
  );
  const [universe, setUniverse] = useState<OracleUniverse | null>(null);
  const [selection, setSelection] = useState<ScopeSelection>(
    (config.selection as ScopeSelection) || DEFAULT_SELECTION
  );
  const [isPassing, setIsPassing] = useState(false);

  // Drop child IDs whose parent was deselected; clear stale zonation dataset
  const reconcileSelection = useCallback(
    (next: ScopeSelection): ScopeSelection => {
      if (!universe) return next;

      const validDatasetIds = next.dataset_ids.filter(did => {
        const ds = universe.datasets.find(d => d.dataset_id === did);
        return ds ? next.well_ids.includes(ds.well_id) : false;
      });

      const validCurveIds = next.curve_ids.filter(cid => {
        const c = universe.curves.find(cv => cv.curve_id === cid);
        return c
          ? next.well_ids.includes(c.well_id) && validDatasetIds.includes(c.dataset_id)
          : false;
      });

      let interval = next.interval;
      if (interval.zonation_dataset_id) {
        const zonDS = universe.zones.find(z => z.zonation_dataset_id === interval.zonation_dataset_id);
        if (zonDS && !next.well_ids.includes(zonDS.well_id)) {
          interval = { ...interval, zonation_dataset_id: null, zone_ids: [] };
        }
      }

      return { ...next, dataset_ids: validDatasetIds, curve_ids: validCurveIds, interval };
    },
    [universe]
  );

  // Persist selection to config when it changes
  const handleSelectionChange = useCallback((newSelection: ScopeSelection) => {
    const reconciled = reconcileSelection(newSelection);
    setSelection(reconciled);
    updateNodeConfig(workflowId, nodeId, {
      ...config,
      selection: reconciled,
    });
  }, [workflowId, nodeId, config, updateNodeConfig, reconcileSelection]);

  // Persist requirement to config when it changes
  const handleRequirementChange = useCallback((newRequirement: ScopeRequirement | null) => {
    setRequirement(newRequirement);
    updateNodeConfig(workflowId, nodeId, {
      ...config,
      requirement: newRequirement,
    });
  }, [workflowId, nodeId, config, updateNodeConfig]);

  const { visibleWells, visibleDatasets, visibleCurves, readiness } = useScopeOracleSelectors(universe, selection, requirement);

  useScopeOracleEffects(workflowId, nodeId, requirement, handleRequirementChange, setUniverse, handleSelectionChange);

  // Auto-seed selection when universe arrives (only if no saved selection)
  useEffect(() => {
    if (universe && selection.well_ids.length === 0 && selection.dataset_ids.length === 0 && selection.curve_ids.length === 0) {
      handleSelectionChange({
        well_ids: universe.wells.filter(w => w.satisfies_requirement).map(w => w.well_id),
        dataset_ids: universe.datasets.filter(d => d.satisfies_requirement).map(d => d.dataset_id),
        curve_ids: universe.curves.filter(c => c.satisfies_requirement).map(c => c.curve_id),
        interval: {
          mode: 'full_dataset',
          zonation_dataset_id: null,
          zone_ids: [],
        },
      });
    }
  }, [universe]);

  const wellNamesMap = useMemo(() => {
    const map: Record<string, string> = {};
    universe?.wells.forEach(w => { map[w.well_id] = w.well_name; });
    return map;
  }, [universe]);

  // Restore requirement from hint
  const handleRestore = useCallback(() => {
    const outgoingEdge = edges.find((e) => e.sourceNodeId === nodeId);
    if (!outgoingEdge) return;
    const targetNode = nodes.find((n) => n.id === outgoingEdge.targetNodeId);
    if (!targetNode) return;
    const reg = getNodeByType(targetNode.type);
    const hints = reg?.scopeHints;
    if (hints?.requiredMeasurements && hints.requiredMeasurements.length > 0) {
      handleRequirementChange({
        axis: 'measurement',
        value: hints.requiredMeasurements[0],
        source: 'vshale_hint',
      });
    }
  }, [edges, nodes, nodeId, handleRequirementChange]);

  const onPass = async () => {
    setIsPassing(true);
    try {
      if (!universe) return;

      // Build a fast lookup of selected zones per well (only in zones mode)
      const selectedZonesPerWell: Record<string, typeof universe.zones> = {};
      if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0) {
        for (const zone of universe.zones) {
          if (selection.interval.zone_ids.includes(zone.zone_id)) {
            if (!selectedZonesPerWell[zone.well_id]) selectedZonesPerWell[zone.well_id] = [];
            selectedZonesPerWell[zone.well_id].push(zone);
          }
        }
      }

      const resolved = universe.curves
        .filter(c =>
          selection.curve_ids.includes(c.curve_id) &&
          selection.well_ids.includes(c.well_id) &&
          selection.dataset_ids.includes(c.dataset_id)
        )
        .map(c => {
          const well = universe.wells.find(w => w.well_id === c.well_id);
          const ds = universe.datasets.find(d => d.dataset_id === c.dataset_id);
          const zones = (selectedZonesPerWell[c.well_id] || []).map(z => ({
            zone_id: z.zone_id,
            zone_name: z.zone_name,
            top_md: z.top_md,
            base_md: z.base_md,
          }));
          return {
            well_id: c.well_id,
            well_name: well?.well_name || '',
            dataset_id: c.dataset_id,
            dataset_name: ds?.dataset_name || '',
            curve_id: c.curve_id,
            curve_name: c.curve_name,
            measurement: c.measurement,
            point_count: c.point_count,
            depth_range_md: [c.depth_min_md, c.depth_max_md] as [number, number],
            zones,
          };
        });

      const contract = {
        contract_version: '1.0',
        node: 'scope',
        emitted_at: new Date().toISOString(),
        requirement,
        selection,
        resolved,
        readiness,
        summary: `${selection.well_ids.length} wells · ${selection.curve_ids.length} curves · ${
          selection.interval.mode === 'zones'
            ? selection.interval.zone_ids.length + ' zones'
            : 'full interval'
        }`,
      };

      updateNodeOutputs(workflowId, nodeId, { scope: contract });
    } finally {
      setIsPassing(false);
    }
  };

  const isConnected = edges.some(e => e.sourceNodeId === nodeId);

  const matchingWellIds = universe?.wells.filter(w => w.satisfies_requirement).map(w => w.well_id) || [];
  const matchingDatasetIds = universe?.datasets.filter(d => d.satisfies_requirement).map(d => d.dataset_id) || [];
  const matchingCurveIds = universe?.curves.filter(c => c.satisfies_requirement).map(c => c.curve_id) || [];

  return (
    <div className="flex flex-col gap-4 p-1 overflow-y-auto overflow-x-hidden">
      <div className="flex flex-col gap-2">
        <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold px-1 sticky top-0 bg-slate-900/95 py-1 z-10">
          Scope Oracle
        </p>
        <RequirementStrip
          requirement={requirement}
          isConnected={isConnected}
          onClear={() => handleRequirementChange(null)}
          onRestore={handleRestore}
        />
      </div>

      <StatsBar stats={universe?.stats || null} />

      <div className="flex flex-col gap-3 pb-2">
        <EntityPanel
          label="Curves"
          rows={visibleCurves}
          selected={selection.curve_ids}
          onToggle={(id) => handleSelectionChange({ ...selection, curve_ids: selection.curve_ids.includes(id) ? selection.curve_ids.filter(x => x !== id) : [...selection.curve_ids, id] })}
          onSelectAll={(ids) => handleSelectionChange({ ...selection, curve_ids: ids })}
          onClearAll={() => handleSelectionChange({ ...selection, curve_ids: [] })}
          matchingIds={matchingCurveIds}
        />

        <EntityPanel
          label="Datasets"
          rows={visibleDatasets}
          selected={selection.dataset_ids}
          onToggle={(id) => handleSelectionChange({ ...selection, dataset_ids: selection.dataset_ids.includes(id) ? selection.dataset_ids.filter(x => x !== id) : [...selection.dataset_ids, id] })}
          onSelectAll={(ids) => handleSelectionChange({ ...selection, dataset_ids: ids })}
          onClearAll={() => handleSelectionChange({ ...selection, dataset_ids: [] })}
          matchingIds={matchingDatasetIds}
        />

        <EntityPanel
          label="Wells"
          rows={visibleWells}
          selected={selection.well_ids}
          onToggle={(id) => handleSelectionChange({ ...selection, well_ids: selection.well_ids.includes(id) ? selection.well_ids.filter(x => x !== id) : [...selection.well_ids, id] })}
          onSelectAll={(ids) => handleSelectionChange({ ...selection, well_ids: ids })}
          onClearAll={() => handleSelectionChange({ ...selection, well_ids: [] })}
          matchingIds={matchingWellIds}
        />

        <IntervalSelector
          selection={selection.interval}
          zones={universe?.zones || []}
          onUpdate={(patch) => handleSelectionChange({ ...selection, interval: { ...selection.interval, ...patch } })}
          wellNames={wellNamesMap}
          selectedWellIds={selection.well_ids}
        />
      </div>

      <ReadinessCard
        readiness={readiness}
        onPass={onPass}
        isPassing={isPassing}
      />
    </div>
  );
}
