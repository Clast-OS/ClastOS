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

export function ScopeOraclePanel({ workflowId, nodeId }: Props) {
  const updateNodeOutputs = useWorkflowStore((state) => state.updateNodeOutputs);
  const edges = useWorkflowStore((s) => s.getActiveWorkflow()?.edges || []);
  const nodes = useWorkflowStore((s) => s.getActiveWorkflow()?.nodes || []);

  const [requirement, setRequirement] = useState<ScopeRequirement | null>(null);
  const [universe, setUniverse] = useState<OracleUniverse | null>(null);
  const [selection, setSelection] = useState<ScopeSelection>(DEFAULT_SELECTION);
  const [isPassing, setIsPassing] = useState(false);

  const { visibleWells, visibleDatasets, visibleCurves, readiness } = useScopeOracleSelectors(universe, selection, requirement);

  useScopeOracleEffects(workflowId, nodeId, requirement, setRequirement, setUniverse, setSelection);

  // Auto-seed selection when universe arrives
  useEffect(() => {
    if (universe) {
      setSelection({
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
      setRequirement({
        axis: 'measurement',
        value: hints.requiredMeasurements[0],
        source: 'vshale_hint',
      });
    }
  }, [edges, nodes, nodeId]);

  const onPass = async () => {
    setIsPassing(true);
    try {
        const resolved = universe?.curves
            .filter(c => selection.curve_ids.includes(c.curve_id))
            .map(c => {
                const well = universe.wells.find(w => w.well_id === c.well_id);
                const ds = universe.datasets.find(d => d.dataset_id === c.dataset_id);
                return {
                    well_id: c.well_id,
                    well_name: well?.well_name || '',
                    dataset_id: c.dataset_id,
                    dataset_name: ds?.dataset_name || '',
                    curve_id: c.curve_id,
                    curve_name: c.curve_name,
                    measurement: c.measurement,
                    point_count: c.point_count,
                    depth_range_md: [0, 1000] as [number, number],
                    zones: []
                };
            }) || [];

        const contract = {
            contract_version: '1.0',
            node: 'scope',
            emitted_at: new Date().toISOString(),
            requirement,
            selection,
            resolved,
            readiness,
            summary: `${selection.well_ids.length} wells · ${selection.curve_ids.length} curves · ${selection.interval.mode === 'zones' ? selection.interval.zone_ids.length + ' zones' : 'full interval'}`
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
    <div className="flex flex-col gap-4 p-1">
      <div className="flex flex-col gap-2">
        <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold px-1">
          Scope Oracle
        </p>
        <RequirementStrip
          requirement={requirement}
          isConnected={isConnected}
          onClear={() => setRequirement(null)}
          onRestore={handleRestore}
        />
      </div>

      <StatsBar stats={universe?.stats || null} />

      <div className="flex flex-col gap-3">
        <EntityPanel
          label="Wells"
          rows={visibleWells}
          selected={selection.well_ids}
          onToggle={(id) => setSelection(s => ({ ...s, well_ids: s.well_ids.includes(id) ? s.well_ids.filter(x => x !== id) : [...s.well_ids, id] }))}
          onSelectAll={(ids) => setSelection(s => ({ ...s, well_ids: ids }))}
          onClearAll={() => setSelection(s => ({ ...s, well_ids: [] }))}
          matchingIds={matchingWellIds}
        />

        <EntityPanel
          label="Datasets"
          rows={visibleDatasets}
          selected={selection.dataset_ids}
          onToggle={(id) => setSelection(s => ({ ...s, dataset_ids: s.dataset_ids.includes(id) ? s.dataset_ids.filter(x => x !== id) : [...s.dataset_ids, id] }))}
          onSelectAll={(ids) => setSelection(s => ({ ...s, dataset_ids: ids }))}
          onClearAll={() => setSelection(s => ({ ...s, dataset_ids: [] }))}
          matchingIds={matchingDatasetIds}
        />

        <EntityPanel
          label="Curves"
          rows={visibleCurves}
          selected={selection.curve_ids}
          onToggle={(id) => setSelection(s => ({ ...s, curve_ids: s.curve_ids.includes(id) ? s.curve_ids.filter(x => x !== id) : [...s.curve_ids, id] }))}
          onSelectAll={(ids) => setSelection(s => ({ ...s, curve_ids: ids }))}
          onClearAll={() => setSelection(s => ({ ...s, curve_ids: [] }))}
          matchingIds={matchingCurveIds}
        />

        <IntervalSelector
          selection={selection.interval}
          zones={universe?.zones || []}
          onUpdate={(patch) => setSelection(s => ({ ...s, interval: { ...s.interval, ...patch } }))}
          wellNames={wellNamesMap}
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
