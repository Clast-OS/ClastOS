import { useEffect, useCallback } from 'react';
import { useWorkflowStore } from '../../stores/workflowStore';
import { useProjectStore } from '../../shared/stores/projectStore';
import { getNodeByType } from '../nodes';
import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1';
import { fetchBackend } from '../../lib/fetchBackend';

const oracleUniverseCache = new Map<string, OracleUniverse>();

export function getScopeOracleCacheKey(
  projectId: string | null | undefined,
  requirement: ScopeRequirement | null | undefined
) {
  if (!projectId || !requirement?.value) return null;
  return `${projectId}:${requirement.axis}:${requirement.value}`;
}

export function readScopeOracleUniverse(
  projectId: string | null | undefined,
  requirement: ScopeRequirement | null | undefined
) {
  const key = getScopeOracleCacheKey(projectId, requirement);
  return key ? oracleUniverseCache.get(key) ?? null : null;
}

export function writeScopeOracleUniverse(
  projectId: string | null | undefined,
  requirement: ScopeRequirement | null | undefined,
  universe: OracleUniverse
) {
  const key = getScopeOracleCacheKey(projectId, requirement);
  if (key) oracleUniverseCache.set(key, universe);
}

export function clearScopeOracleUniverseCache() {
  oracleUniverseCache.clear();
}

export function useScopeOracleEffects(
  _workflowId: string,
  nodeId: string,
  requirement: ScopeRequirement | null,
  setRequirement: (req: ScopeRequirement | null) => void,
  setUniverse: (univ: OracleUniverse | null) => void,
  _setSelection: (sel: ScopeSelection) => void
) {
  const edges = useWorkflowStore((s) => s.getActiveWorkflow()?.edges || []);
  const nodes = useWorkflowStore((s) => s.getActiveWorkflow()?.nodes || []);
  const activeProjectId = useProjectStore((s) => s.activeProject?.project_id);

  // 1. Edge Connection Effect — auto-hydrate requirement from all downstream nodes' scopeHints
  useEffect(() => {
    const outgoingEdges = edges.filter((e) => e.sourceNodeId === nodeId);
    if (outgoingEdges.length === 0) {
      if (requirement && requirement.source !== 'manual_override') {
        setRequirement(null);
      }
      return;
    }

    // Collect required measurements from all downstream nodes
    const allMeasurements: string[] = [];
    for (const edge of outgoingEdges) {
      const targetNode = nodes.find((n) => n.id === edge.targetNodeId);
      if (!targetNode) continue;
      const reg = getNodeByType(targetNode.type);
      const hints = reg?.scopeHints;
      if (hints?.requiredMeasurements) {
        allMeasurements.push(...hints.requiredMeasurements);
      }
    }

    if (allMeasurements.length === 0) return;

    const newValue = allMeasurements[0];
    if (!requirement || requirement.value !== newValue) {
      setRequirement({
        axis: 'measurement',
        value: newValue,
        source: 'vshale_hint',
      });
    }
  }, [edges, nodes, nodeId, requirement, setRequirement]);

  // 2. Universe Fetch Effect
  useEffect(() => {
    if (!activeProjectId || !requirement?.value) {
      setUniverse(null);
      return;
    }

    const fetchUniverse = async () => {
      try {
        const data = await fetchBackend('/workflow/scope/oracle', {
          method: 'POST',
          body: JSON.stringify({
            project_id: activeProjectId,
            requirement: { axis: requirement.axis, value: requirement.value },
          }),
        });
        const result = (await data.json()) as OracleUniverse;
        writeScopeOracleUniverse(activeProjectId, requirement, result);
        setUniverse(result);
      } catch (e) {
        console.error('Failed to fetch oracle universe:', e);
        if (!readScopeOracleUniverse(activeProjectId, requirement)) setUniverse(null);
      }
    };

    fetchUniverse();
  }, [activeProjectId, requirement?.axis, requirement?.value, setUniverse]);

  // 3. Restore requirement from hint (reads all downstream edges)
  const restoreFromHint = useCallback(() => {
    const edges = useWorkflowStore.getState().getActiveWorkflow()?.edges || [];
    const nodes = useWorkflowStore.getState().getActiveWorkflow()?.nodes || [];
    const outgoingEdges = edges.filter((e) => e.sourceNodeId === nodeId);
    const allMeasurements: string[] = [];
    for (const edge of outgoingEdges) {
      const targetNode = nodes.find((n) => n.id === edge.targetNodeId);
      if (!targetNode) continue;
      const reg = getNodeByType(targetNode.type);
      const hints = reg?.scopeHints;
      if (hints?.requiredMeasurements) {
        allMeasurements.push(...hints.requiredMeasurements);
      }
    }
    if (allMeasurements.length > 0) {
      setRequirement({
        axis: 'measurement',
        value: allMeasurements[0],
        source: 'vshale_hint',
      });
    }
  }, [nodeId, setRequirement]);

  // Expose restore on the setRequirement callback's closure
  (setRequirement as any).__restoreFromHint = restoreFromHint;
}
