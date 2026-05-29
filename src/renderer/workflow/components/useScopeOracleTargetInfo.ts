import { useCallback, useMemo } from 'react';
import { useWorkflowStore } from '../../stores/workflowStore';
import { getNodeByType } from '../nodes';
import { isUserNodeType } from '../nodes/userNode';
import { resolveUserNodeLabel } from '../nodes/userNodeLabel';

export function useScopeOracleTargetInfo(nodeId: string, handleRequirementChange: ((...args: never[]) => void) & { __restoreFromHint?: () => void }) {
  const edges = useWorkflowStore((state) => state.getActiveWorkflow()?.edges || []);
  const nodes = useWorkflowStore((state) => state.getActiveWorkflow()?.nodes || []);
  const handleRestore = useCallback(() => { handleRequirementChange.__restoreFromHint?.(); }, [handleRequirementChange]);
  const targetNodeLabel = useMemo(() => {
    const labels = edges
      .filter((item) => item.sourceNodeId === nodeId)
      .map((edge) => nodes.find((item) => item.id === edge.targetNodeId))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map((item) => {
        const registration = getNodeByType(item.type);
        if (!registration) return null;
        if (isUserNodeType(item.type)) return resolveUserNodeLabel(item.type, item.config.nodeLabel);
        return typeof item.config.nodeLabel === 'string' && item.config.nodeLabel.trim() ? item.config.nodeLabel.trim() : registration.displayName;
      })
      .filter((item): item is string => Boolean(item));
    return labels.length === 0 ? null : labels.length === 1 ? labels[0] : `${labels.length} downstream nodes`;
  }, [edges, nodeId, nodes]);
  return { handleRestore, isConnected: edges.some((item) => item.sourceNodeId === nodeId), targetNodeLabel };
}
