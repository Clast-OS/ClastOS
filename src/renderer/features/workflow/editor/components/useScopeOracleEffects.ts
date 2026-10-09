import { useEffect, useCallback, useState } from 'react';
import { useWorkflowStore } from '../../store';
import { useProjectStore } from '../../../../shared/stores/projectStore';
import { getNodeByType } from '../nodes';
import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1';
import { fetchBackend } from '../../../../lib/fetchBackend';
import { listUserNodes } from '../../../user-nodes/api';
import { getCachedUserNode } from '../../../user-nodes/userNodeRegistryCache';
import type { UserNodeRecord } from '../../../user-nodes/types';
import { downstreamRequirements } from './scopeRequirementHints';
import { fetchArchiveMeasurementRequirements } from './scopeAutoSeed';
import { mergeUniverses } from './scopeUniverseMerge';
import { isUserNodeType } from '../nodes/userNode';
import type { WorkflowEdge, WorkflowNode } from '../types';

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

// Scope nodes already auto-seeded from the archive vocabulary this session.
// Once-only: clearing seeded requirements afterwards is the user taking over,
// and reseeding would fight them.
const autoSeededScopeNodes = new Set<string>();

export function clearScopeAutoSeedCache() {
  autoSeededScopeNodes.clear();
}

export function useScopeOracleEffects(
  workflowId: string,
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
  const [userNodes, setUserNodes] = useState<UserNodeRecord[]>(() => cachedUserNodes(edges, nodes, nodeId));
  const [userNodesLoaded, setUserNodesLoaded] = useState(false);

  // 1. Edge Connection Effect — auto-hydrate requirement from all downstream nodes' scopeHints
  useEffect(() => {
    const cached = cachedUserNodes(edges, nodes, nodeId);
    if (cached.length === 0) return;
    setUserNodes((current) => mergeUserNodes(current, cached));
  }, [edges, nodeId, nodes]);

  useEffect(() => {
    let alive = true;
    listUserNodes().then((items) => {
      if (!alive) return;
      setUserNodes(items.filter((item) => item.active && item.valid));
      setUserNodesLoaded(true);
    }).catch(() => { if (alive) setUserNodesLoaded(true); });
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
    if (!userNodesLoaded && preservesPendingUserNodeRequirements(outgoingEdges, nodes, requirements, inferred, userNodes)) return;
    if (inferred.length === 0) {
      // Agnostic downstream (QC Audit, ML with empty config) contributes no
      // priors. Seed once from the live archive vocabulary so the Scope
      // passes automatically with no typing; afterwards the Scope owns them.
      // Never held hostage by the user-node registry when no user node is
      // even connected.
      const needsUserNodes = outgoingEdges.some((edge) => {
        const target = nodes.find((item) => item.id === edge.targetNodeId);
        return target !== undefined && isUserNodeType(target.type);
      });
      if (requirements.length === 0 && activeProjectId && (userNodesLoaded || !needsUserNodes)) {
        seedScopeFromVocabulary(workflowId, nodeId, setRequirement, setRequirements);
      }
      return;
    }
    if (sameRequirements(requirements, inferred)) return;

    setRequirement(inferred[0]);
    setRequirements(inferred);
  }, [activeProjectId, edges, nodes, nodeId, requirement, requirements, setRequirement, setRequirements, userNodes, userNodesLoaded, workflowId]);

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
  // (typed to match the reader in useScopeOracleTargetInfo — no `any`).
  (setRequirement as ((req: ScopeRequirement | null) => void) & { __restoreFromHint?: () => void }).__restoreFromHint = restoreFromHint;
}

function seedScopeFromVocabulary(
  workflowId: string,
  nodeId: string,
  setRequirement: (req: ScopeRequirement | null) => void,
  setRequirements: (reqs: ScopeRequirement[]) => void,
) {
  const key = `${workflowId}:${nodeId}`;
  if (autoSeededScopeNodes.has(key)) return;
  autoSeededScopeNodes.add(key);
  void (async () => {
    try {
      const seeded = await fetchArchiveMeasurementRequirements();
      if (seeded.length === 0) return;
      // The user may have typed requirements while the vocabulary loaded.
      const latest = useWorkflowStore.getState().getNode(workflowId, nodeId);
      const current = (latest?.config as { requirements?: unknown } | undefined)?.requirements;
      if (Array.isArray(current) && current.length > 0) return;
      setRequirement(seeded[0]);
      setRequirements(seeded);
    } catch {
      // Vocabulary unreachable: the Scope stays empty and the manual adder
      // plus per-node feature fields remain available. No retry; reconnecting
      // or typing requirements moves the Scope forward instead.
    }
  })();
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

function cachedUserNodes(edges: WorkflowEdge[], nodes: WorkflowNode[], nodeId: string) {
  return edges
    .filter((item) => item.sourceNodeId === nodeId)
    .map((edge) => nodes.find((item) => item.id === edge.targetNodeId)?.type)
    .filter((type): type is string => typeof type === 'string' && isUserNodeType(type))
    .map((type) => getCachedUserNode(type.slice('user_node:'.length)))
    .filter((item): item is UserNodeRecord => Boolean(item));
}

function mergeUserNodes(current: UserNodeRecord[], cached: UserNodeRecord[]) {
  return Array.from(new Map([...current, ...cached].map((item) => [item.id, item])).values());
}

function preservesPendingUserNodeRequirements(
  edges: WorkflowEdge[],
  nodes: WorkflowNode[],
  current: ScopeRequirement[],
  inferred: ScopeRequirement[],
  userNodes: UserNodeRecord[],
) {
  if (!current.some((item) => item.source === 'user_node_hint')) return false;
  const unresolvedUserNode = edges.some((edge) => {
    const target = nodes.find((item) => item.id === edge.targetNodeId);
    if (!target || !isUserNodeType(target.type)) return false;
    return !userNodes.some((item) => item.id === target.type.slice('user_node:'.length));
  });
  const inferredKeys = new Set(inferred.map(key));
  return unresolvedUserNode && current.some((item) => item.source === 'user_node_hint' && !inferredKeys.has(key(item)));
}
