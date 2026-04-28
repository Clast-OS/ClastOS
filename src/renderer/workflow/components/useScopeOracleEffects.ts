import { useEffect, useCallback, useState } from 'react';
import { useWorkflowStore } from '../../stores/workflowStore';
import { useProjectStore } from '../../shared/stores/projectStore';
import { getNodeByType } from '../nodes';
import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1';
import { fetchBackend } from '../../lib/fetchBackend';
import { listUserNodes } from '../../features/user-nodes/api';
import type { UserNodeRecord } from '../../features/user-nodes/types';
import { downstreamRequirements } from './scopeRequirementHints';
import { mergeUniverses } from './scopeUniverseMerge';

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
  requirements: ScopeRequirement[],
  setRequirement: (req: ScopeRequirement | null) => void,
  setRequirements: (reqs: ScopeRequirement[]) => void,
  setUniverse: (univ: OracleUniverse | null) => void,
  _setSelection: (sel: ScopeSelection) => void
) {
  const edges = useWorkflowStore((s) => s.getActiveWorkflow()?.edges || []);
  const nodes = useWorkflowStore((s) => s.getActiveWorkflow()?.nodes || []);
  const activeProjectId = useProjectStore((s) => s.activeProject?.project_id);
  const [userNodes, setUserNodes] = useState<UserNodeRecord[]>([]);

  // 1. Edge Connection Effect — auto-hydrate requirement from all downstream nodes' scopeHints
  useEffect(() => {
    let alive = true;
    listUserNodes().then((items) => {
      if (alive) setUserNodes(items.filter((item) => item.active && item.valid));
    }).catch(() => { if (alive) setUserNodes([]); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const outgoingEdges = edges.filter((e) => e.sourceNodeId === nodeId);
    if (outgoingEdges.length === 0) {
      if (requirement && requirement.source !== 'manual_override') {
        setRequirement(null);
        setRequirements([]);
      }
      return;
    }

    const inferred = downstreamRequirements(edges, nodes, nodeId, userNodes, getNodeByType);
    if (inferred.length === 0 || sameRequirements(requirements, inferred)) return;

    setRequirement(inferred[0]);
    setRequirements(inferred);
  }, [edges, nodes, nodeId, requirement, requirements, setRequirement, setRequirements, userNodes]);

  // 2. Universe Fetch Effect
  useEffect(() => {
    const activeRequirements = requirements.length > 0 ? requirements : requirement ? [requirement] : [];
    if (!activeProjectId || activeRequirements.length === 0) {
      setUniverse(null);
      return;
    }

    const loadUniverses = async () => {
      try {
        const result = await Promise.all(activeRequirements.map((req) => fetchUniverse(activeProjectId, req)));
        setUniverse(mergeUniverses(result));
      } catch (e) {
        console.error('Failed to fetch oracle universe:', e);
        const cached = activeRequirements.map((req) => readScopeOracleUniverse(activeProjectId, req)).filter(Boolean) as OracleUniverse[];
        setUniverse(mergeUniverses(cached));
      }
    };

    loadUniverses();
  }, [activeProjectId, requirement, requirements, setUniverse]);

  // 3. Restore requirement from hint (reads all downstream edges)
  const restoreFromHint = useCallback(() => {
    const edges = useWorkflowStore.getState().getActiveWorkflow()?.edges || [];
    const nodes = useWorkflowStore.getState().getActiveWorkflow()?.nodes || [];
    const inferred = downstreamRequirements(edges, nodes, nodeId, userNodes, getNodeByType);
    if (inferred.length > 0) {
      setRequirement(inferred[0]);
      setRequirements(inferred);
    }
  }, [nodeId, setRequirement, setRequirements, userNodes]);

  // Expose restore on the setRequirement callback's closure
  (setRequirement as any).__restoreFromHint = restoreFromHint;
}

async function fetchUniverse(projectId: string, requirement: ScopeRequirement) {
  const data = await fetchBackend('/workflow/scope/oracle', {
    method: 'POST',
    body: JSON.stringify({ project_id: projectId, requirement: { axis: requirement.axis, value: requirement.value } }),
  });
  const result = (await data.json()) as OracleUniverse;
  writeScopeOracleUniverse(projectId, requirement, result);
  return result;
}

function sameRequirements(left: ScopeRequirement[], right: ScopeRequirement[]) {
  return JSON.stringify(left.map(key)) === JSON.stringify(right.map(key));
}

const key = (item: ScopeRequirement) => `${item.axis}:${item.value}`;
