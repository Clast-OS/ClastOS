import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useWorkflowStore } from '../../stores/workflowStore';
import { useProjectStore } from '../../shared/stores/projectStore';
import { fetchBackend } from '../../lib/fetchBackend';
import { RequirementStrip } from './RequirementStrip';
import { StatsBar } from './StatsBar';
import { EntityPanel } from './EntityPanel';
import { IntervalSelector } from './IntervalSelector';
import { ReadinessCard } from './ReadinessCard';
import { useScopeOracleSelectors } from './useScopeOracleSelectors';
import { readScopeOracleUniverse, useScopeOracleEffects } from './useScopeOracleEffects';
import { getNodeByType } from '../nodes';
import type { OracleUniverse, ScopeSelection, ScopeRequirement, ScopeReadiness, ScopeV1Contract } from '../contracts/scopeV1';
import { mergeUniverses } from './scopeUniverseMerge';
import { isUserNodeType } from '../nodes/userNode';
import { resolveUserNodeLabel } from '../nodes/userNodeLabel';

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

const DEFAULT_SELECTION: ScopeSelection = {
  well_ids: [],
  dataset_name_filter: [],
  curve_name_filter: [],
  interval: {
    mode: 'full_dataset',
    zonation_dataset_id: null,
    zone_ids: [],
  },
};

type ScopeOracleOutputs = {
  wells: Array<{ well_id: string; well_name: string }>;
  scope: Omit<ScopeV1Contract, 'emitted_at'>;
};

/** Safely coerce a persisted config value into a valid ScopeSelection.
 *  Handles stale configs that still carry old `curve_ids` / `dataset_ids` fields. */
function coerceSelection(raw: unknown): ScopeSelection {
  if (!raw || typeof raw !== 'object') return DEFAULT_SELECTION;
  const s = raw as Record<string, unknown>;
  return {
    well_ids: Array.isArray(s.well_ids) ? (s.well_ids as string[]) : [],
    dataset_name_filter: Array.isArray(s.dataset_name_filter)
      ? (s.dataset_name_filter as string[])
      : [],
    curve_name_filter: Array.isArray(s.curve_name_filter)
      ? (s.curve_name_filter as string[])
      : [],
    interval: s.interval && typeof s.interval === 'object'
      ? (s.interval as ScopeSelection['interval'])
      : DEFAULT_SELECTION.interval,
  };
}

function coerceRequirements(raw: unknown, fallback: ScopeRequirement | null) {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is ScopeRequirement => Boolean(
      item && typeof item === 'object' && 'axis' in item && 'value' in item
    ));
  }
  return fallback ? [fallback] : [];
}

function buildScopeOracleOutputs(
  universe: OracleUniverse | null,
  selection: ScopeSelection,
  requirement: ScopeRequirement | null,
  requirements: ScopeRequirement[],
  readiness: ScopeReadiness
): ScopeOracleOutputs | null {
  if (!universe || !requirement) return null;
  const activeRequirements = requirements.length > 0 ? requirements : [requirement];
  const datasetTypes = new Map(universe.dataset_groups.flatMap(group =>
    group.instances.map((inst) => [inst.dataset_id, group.dataset_type] as const)
  ));
  const selectedZonesPerWell: Record<string, typeof universe.zones> = {};
  if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0) {
    for (const zone of universe.zones) {
      if (!selection.interval.zone_ids.includes(zone.zone_id)) continue;
      if (!selectedZonesPerWell[zone.well_id]) selectedZonesPerWell[zone.well_id] = [];
      selectedZonesPerWell[zone.well_id].push(zone);
    }
  }
  const resolved = [];
  for (const group of universe.curve_groups) {
    if (!selection.curve_name_filter.includes(group.curve_name) || !group.satisfies_requirement) continue;
    for (const inst of group.instances) {
      if (!selection.well_ids.includes(inst.well_id)) continue;
      if (selection.dataset_name_filter.length > 0 && !selection.dataset_name_filter.includes(inst.dataset_name)) continue;
      const well = universe.wells.find((item) => item.well_id === inst.well_id);
      resolved.push({
        well_id: inst.well_id,
        well_name: well?.well_name || '',
        dataset_id: inst.dataset_id,
        dataset_name: inst.dataset_name,
        dataset_type: datasetTypes.get(inst.dataset_id),
        curve_id: inst.curve_id,
        curve_name: group.curve_name,
        measurement: group.measurement,
        point_count: inst.point_count,
        depth_range_md: [inst.depth_min_md, inst.depth_max_md] as [number, number],
        requirement: matchingRequirement(group.curve_name, group.measurement, activeRequirements),
        requirement_index: matchingRequirementIndex(group.curve_name, group.measurement, activeRequirements),
        zones: (selectedZonesPerWell[inst.well_id] || []).map((zone) => ({
          zone_id: zone.zone_id,
          zone_name: zone.zone_name,
          top_md: zone.top_md,
          base_md: zone.base_md,
        })),
      });
    }
  }
  return {
    wells: Array.from(new Map(resolved.map((row) => [row.well_id, { well_id: row.well_id, well_name: row.well_name }])).values()),
    scope: {
      contract_version: activeRequirements.length > 1 ? '1.1' : '1.0',
      node: 'scope',
      requirement,
      requirements: activeRequirements,
      selection,
      resolved,
      readiness,
      summary: `${selection.well_ids.length} wells · ${selection.curve_name_filter.length} curve name${selection.curve_name_filter.length !== 1 ? 's' : ''} · ${selection.interval.mode === 'zones' ? selection.interval.zone_ids.length + ' zones' : 'full interval'}`,
    },
  };
}

function matchingRequirement(curveName: string, measurement: string, requirements: ScopeRequirement[]) {
  return requirements[matchingRequirementIndex(curveName, measurement, requirements)];
}

function matchingRequirementIndex(curveName: string, measurement: string, requirements: ScopeRequirement[]) {
  const index = requirements.findIndex((req) => (
    (req.axis === 'measurement' && req.value.toLowerCase() === measurement.toLowerCase()) ||
    (req.axis === 'mnemonic' && req.value.toLowerCase() === curveName.toLowerCase())
  ));
  return index >= 0 ? index : 0;
}

function requirementKey(projectId: string | null | undefined, requirements: ScopeRequirement[], requirement: ScopeRequirement | null) {
  const activeRequirements = resolvedRequirements(requirements, requirement);
  if (!projectId || activeRequirements.length === 0) return null;
  return `${projectId}:${activeRequirements.map((item) => `${item.axis}:${item.value}`).join('|')}`;
}

function resolvedRequirements(requirements: ScopeRequirement[], requirement: ScopeRequirement | null) {
  return requirements.length > 0 ? requirements : requirement ? [requirement] : [];
}

function readCachedUniverse(
  projectId: string | null | undefined,
  requirements: ScopeRequirement[],
  requirement: ScopeRequirement | null,
) {
  return mergeUniverses(
    resolvedRequirements(requirements, requirement)
      .map((item) => readScopeOracleUniverse(projectId, item))
      .filter(Boolean) as OracleUniverse[]
  );
}

function seedSelection(universe: OracleUniverse): ScopeSelection {
  return {
    well_ids: universe.wells.filter((item) => item.satisfies_requirement).map((item) => item.well_id),
    dataset_name_filter: universe.dataset_groups.filter((item) => item.satisfies_requirement).map((item) => item.dataset_name),
    curve_name_filter: universe.curve_groups.filter((item) => item.satisfies_requirement).map((item) => item.curve_name),
    interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
  };
}

function selectionKey(selection: ScopeSelection) {
  return JSON.stringify(selection);
}

function sameSelection(left: ScopeSelection, right: ScopeSelection) {
  return selectionKey(left) === selectionKey(right);
}

export function ScopeOraclePanel({ workflowId, nodeId, config }: Props) {
  const updateNodeOutputs = useWorkflowStore((state) => state.updateNodeOutputs);
  const updateNodeConfig = useWorkflowStore((state) => state.updateNodeConfig);
  const edges = useWorkflowStore((s) => s.getActiveWorkflow()?.edges || []);
  const nodes = useWorkflowStore((s) => s.getActiveWorkflow()?.nodes || []);
  const activeProjectId = useProjectStore((state) => state.activeProject?.project_id);
  const initialRequirement = config.requirement as ScopeRequirement | null || null;
  const initialRequirements = coerceRequirements(config.requirements, initialRequirement);

  const [requirement, setRequirement] = useState<ScopeRequirement | null>(
    initialRequirements[0] ?? null
  );
  const [requirements, setRequirements] = useState<ScopeRequirement[]>(initialRequirements);
  const [universe, setUniverse] = useState<OracleUniverse | null>(
    () => readCachedUniverse(activeProjectId, initialRequirements, initialRequirement)
  );
  const [selection, setSelection] = useState<ScopeSelection>(
    coerceSelection(config.selection)
  );
  const [isPassing, setIsPassing] = useState(false);
  const lastSyncedSignature = useRef<string | null>(null);
  const lastUniverseKey = useRef<string | null>(null);
  const lastRequirementKey = useRef<string | null>(requirementKey(activeProjectId, initialRequirements, initialRequirement));
  const pendingSeedKey = useRef<string | null>(null);
  const selectionRef = useRef(selection);

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  // Clear stale zonation dataset if its well is no longer selected
  const reconcileSelection = useCallback(
    (next: ScopeSelection): ScopeSelection => {
      if (!universe) return next;
      let interval = next.interval;
      if (interval.zonation_dataset_id) {
        const zonDS = universe.zones.find(z => z.zonation_dataset_id === interval.zonation_dataset_id);
        if (zonDS && !next.well_ids.includes(zonDS.well_id)) {
          interval = { ...interval, zonation_dataset_id: null, zone_ids: [] };
        }
      }
      return { ...next, interval };
    },
    [universe]
  );

  const handleSelectionChange = useCallback((newSelection: ScopeSelection) => {
    const reconciled = reconcileSelection(newSelection);
    if (sameSelection(selectionRef.current, reconciled)) return;
    selectionRef.current = reconciled;
    setSelection(reconciled);
    updateNodeConfig(workflowId, nodeId, { ...config, selection: reconciled });
  }, [workflowId, nodeId, config, updateNodeConfig, reconcileSelection]);

  const handleRequirementChange = useCallback((newRequirement: ScopeRequirement | null) => {
    setRequirement(newRequirement);
    const nextRequirements = newRequirement ? [newRequirement] : [];
    setRequirements(nextRequirements);
    updateNodeConfig(workflowId, nodeId, { ...config, requirement: newRequirement, requirements: nextRequirements });
  }, [workflowId, nodeId, config, updateNodeConfig]);

  const handleRequirementsChange = useCallback((newRequirements: ScopeRequirement[]) => {
    setRequirements(newRequirements);
    setRequirement(newRequirements[0] ?? null);
    updateNodeConfig(workflowId, nodeId, { ...config, requirement: newRequirements[0] ?? null, requirements: newRequirements });
  }, [workflowId, nodeId, config, updateNodeConfig]);

  const { visibleCurveGroups, visibleDatasetGroups, visibleWells, readiness } =
    useScopeOracleSelectors(universe, selection, requirement);
  const pendingOutputs = useMemo(
    () => buildScopeOracleOutputs(universe, selection, requirement, requirements, readiness),
    [readiness, requirement, requirements, selection, universe]
  );
  const pendingSignature = useMemo(() => JSON.stringify(pendingOutputs), [pendingOutputs]);

  useScopeOracleEffects(
    workflowId, nodeId, requirement, requirements,
    handleRequirementChange, handleRequirementsChange, setUniverse, handleSelectionChange
  );

  const activeRequirementKey = useMemo(
    () => requirementKey(activeProjectId, requirements, requirement),
    [activeProjectId, requirement, requirements]
  );

  useEffect(() => {
    const universeKey = activeRequirementKey;
    if (lastUniverseKey.current === universeKey) return;
    lastUniverseKey.current = universeKey;
    setUniverse(readCachedUniverse(activeProjectId, requirements, requirement));
  }, [activeProjectId, activeRequirementKey, requirement, requirements]);

  useEffect(() => {
    if (lastRequirementKey.current === activeRequirementKey) return;
    lastRequirementKey.current = activeRequirementKey;
    pendingSeedKey.current = activeRequirementKey;
  }, [activeRequirementKey]);

  const refreshUniverse = useCallback(async () => {
    const activeRequirements = resolvedRequirements(requirements, requirement);
    if (!activeProjectId || activeRequirements.length === 0) return;
    try {
      const universes = await Promise.all(activeRequirements.map(async (req) => {
        const response = await fetchBackend('/workflow/scope/oracle', {
          method: 'POST',
          body: JSON.stringify({ project_id: activeProjectId, requirement: { axis: req.axis, value: req.value } }),
        });
        return (await response.json()) as OracleUniverse;
      }));
      setUniverse(mergeUniverses(universes));
    } catch (error) {
      console.error('Failed to refresh oracle universe:', error);
      setUniverse(null);
    }
  }, [activeProjectId, requirement, requirements]);

  useEffect(() => {
    const handleProjectRefresh = () => { void refreshUniverse(); };
    window.addEventListener('clastos:project-browser-refreshed', handleProjectRefresh);
    window.addEventListener('clastos:well-loaded', handleProjectRefresh);
    return () => {
      window.removeEventListener('clastos:project-browser-refreshed', handleProjectRefresh);
      window.removeEventListener('clastos:well-loaded', handleProjectRefresh);
    };
  }, [refreshUniverse]);

  const emitOutputs = useCallback((outputs: ScopeOracleOutputs | null) => {
    if (!outputs) {
      updateNodeOutputs(workflowId, nodeId, {});
      return;
    }
    updateNodeOutputs(workflowId, nodeId, {
      wells: outputs.wells,
      scope: { ...outputs.scope, emitted_at: new Date().toISOString() },
    });
  }, [nodeId, updateNodeOutputs, workflowId]);

  // Auto-seed on first load, and reseed when the requirement itself changes.
  useEffect(() => {
    if (!universe) return;
    const seededSelection = seedSelection(universe);
    const hasSelection = (
      selection.well_ids.length > 0 ||
      selection.curve_name_filter.length > 0 ||
      selection.dataset_name_filter.length > 0
    );
    if (!hasSelection || pendingSeedKey.current === activeRequirementKey) {
      pendingSeedKey.current = null;
      if (!sameSelection(selection, seededSelection)) handleSelectionChange(seededSelection);
    }
  }, [activeRequirementKey, handleSelectionChange, selection, universe]);

  useEffect(() => {
    if (pendingSignature === lastSyncedSignature.current) return;
    lastSyncedSignature.current = pendingSignature;
    emitOutputs(pendingOutputs);
  }, [emitOutputs, pendingOutputs, pendingSignature]);

  const wellNamesMap = useMemo(() => {
    const map: Record<string, string> = {};
    universe?.wells.forEach(w => { map[w.well_id] = w.well_name; });
    return map;
  }, [universe]);

  // Restore requirement from connected downstream node(s)
  const handleRestore = useCallback(() => {
    const outgoingEdges = edges.filter((e) => e.sourceNodeId === nodeId);
    const allMeasurements: string[] = [];
    for (const edge of outgoingEdges) {
      const targetNode = nodes.find((n) => n.id === edge.targetNodeId);
      if (!targetNode) continue;
      const reg = getNodeByType(targetNode.type);
      const hints = reg?.scopeHints;
      if (hints?.requiredMeasurements) allMeasurements.push(...hints.requiredMeasurements);
    }
    if (allMeasurements.length > 0) {
      handleRequirementChange({ axis: 'measurement', value: allMeasurements[0], source: 'vshale_hint' });
    }
  }, [edges, nodes, nodeId, handleRequirementChange]);

  // Build the resolved contract and pass it downstream
  const onPass = async () => {
    setIsPassing(true);
    try {
      lastSyncedSignature.current = pendingSignature;
      emitOutputs(pendingOutputs);
    } finally {
      setIsPassing(false);
    }
  };

  const isConnected = edges.some(e => e.sourceNodeId === nodeId);
  const targetNodeLabel = useMemo(() => {
    const targetLabels = edges
      .filter((item) => item.sourceNodeId === nodeId)
      .map((edge) => nodes.find((item) => item.id === edge.targetNodeId))
      .filter((targetNode): targetNode is NonNullable<typeof targetNode> => Boolean(targetNode))
      .map((targetNode) => {
        const registration = getNodeByType(targetNode.type);
        if (!registration) return null;
        if (isUserNodeType(targetNode.type)) {
          return resolveUserNodeLabel(targetNode.type, targetNode.config.nodeLabel);
        }
        return typeof targetNode.config.nodeLabel === 'string' && targetNode.config.nodeLabel.trim()
          ? targetNode.config.nodeLabel.trim()
          : registration.displayName;
      })
      .filter((label): label is string => Boolean(label));
    if (targetLabels.length === 0) return null;
    if (targetLabels.length === 1) return targetLabels[0];
    return `${targetLabels.length} downstream nodes`;
  }, [edges, nodeId, nodes]);

  // Matching IDs/names scoped to what's currently visible in each panel (after cross-filtering).
  // This keeps the badge denominator and the "Match" button consistent with the visible rows.
  const matchingCurveNames = visibleCurveGroups.filter(g => g.satisfies).map(g => g.id);
  const matchingDatasetNames = visibleDatasetGroups.filter(g => g.satisfies).map(g => g.id);
  const matchingWellIds = visibleWells.filter(w => w.satisfies).map(w => w.id);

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
          rows={visibleCurveGroups}
          selected={selection.curve_name_filter}
          onToggle={(name) => handleSelectionChange({
            ...selection,
            curve_name_filter: selection.curve_name_filter.includes(name)
              ? selection.curve_name_filter.filter(n => n !== name)
              : [...selection.curve_name_filter, name],
          })}
          onSelectAll={(names) => handleSelectionChange({ ...selection, curve_name_filter: names })}
          onClearAll={() => handleSelectionChange({ ...selection, curve_name_filter: [] })}
          matchingIds={matchingCurveNames}
        />

        <EntityPanel
          label="Datasets"
          rows={visibleDatasetGroups}
          selected={selection.dataset_name_filter}
          onToggle={(name) => handleSelectionChange({
            ...selection,
            dataset_name_filter: selection.dataset_name_filter.includes(name)
              ? selection.dataset_name_filter.filter(n => n !== name)
              : [...selection.dataset_name_filter, name],
          })}
          onSelectAll={(names) => handleSelectionChange({ ...selection, dataset_name_filter: names })}
          onClearAll={() => handleSelectionChange({ ...selection, dataset_name_filter: [] })}
          matchingIds={matchingDatasetNames}
        />

        <EntityPanel
          label="Wells"
          rows={visibleWells}
          selected={selection.well_ids}
          onToggle={(id) => handleSelectionChange({
            ...selection,
            well_ids: selection.well_ids.includes(id)
              ? selection.well_ids.filter(w => w !== id)
              : [...selection.well_ids, id],
          })}
          onSelectAll={(ids) => handleSelectionChange({ ...selection, well_ids: ids })}
          onClearAll={() => handleSelectionChange({ ...selection, well_ids: [] })}
          matchingIds={matchingWellIds}
        />

        <IntervalSelector
          selection={selection.interval}
          zones={universe?.zones || []}
          onUpdate={(patch) => handleSelectionChange({
            ...selection,
            interval: { ...selection.interval, ...patch },
          })}
          wellNames={wellNamesMap}
          selectedWellIds={selection.well_ids}
        />
      </div>

      <ReadinessCard
        readiness={readiness}
        onPass={onPass}
        isPassing={isPassing}
        targetLabel={targetNodeLabel}
      />
    </div>
  );
}
