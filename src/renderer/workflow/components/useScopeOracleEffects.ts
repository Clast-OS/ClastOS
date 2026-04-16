import { useEffect, useCallback } from 'react';
import { useWorkflowStore } from '../../stores/workflowStore';
import { useProjectStore } from '../../shared/stores/projectStore';
import { getNodeByType } from '../nodes';
import type { OracleUniverse, ScopeRequirement, ScopeSelection } from '../contracts/scopeV1';
import { fetchBackend } from '../../lib/fetchBackend';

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

  // 1. Edge Connection Effect — auto-hydrate requirement from downstream node's scopeHints
  useEffect(() => {
    const outgoingEdge = edges.find((e) => e.sourceNodeId === nodeId);
    if (!outgoingEdge) {
      if (requirement && requirement.source !== 'manual_override') {
        setRequirement(null);
      }
      return;
    }

    const targetNode = nodes.find((n) => n.id === outgoingEdge.targetNodeId);
    if (!targetNode) return;

    const reg = getNodeByType(targetNode.type);
    const hints = reg?.scopeHints;
    if (hints?.requiredMeasurements && hints.requiredMeasurements.length > 0) {
      const newValue = hints.requiredMeasurements[0];
      if (!requirement || requirement.value !== newValue) {
        setRequirement({
          axis: 'measurement',
          value: newValue,
          source: 'vshale_hint',
        });
      }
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
        setUniverse(result);
      } catch (e) {
        console.error('Failed to fetch oracle universe:', e);
        setUniverse(null);
      }
    };

    fetchUniverse();
  }, [activeProjectId, requirement?.axis, requirement?.value, setUniverse]);

  // 3. Restore requirement from hint
  const restoreFromHint = useCallback(() => {
    const edges = useWorkflowStore.getState().getActiveWorkflow()?.edges || [];
    const nodes = useWorkflowStore.getState().getActiveWorkflow()?.nodes || [];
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
  }, [nodeId, setRequirement]);

  // Expose restore on the setRequirement callback's closure
  (setRequirement as any).__restoreFromHint = restoreFromHint;
}
