import { createJSONStorage } from 'zustand/middleware'
import { electronStorage } from '../../lib/electronStorage'
import type { Workflow, WorkflowNode } from '../../workflow/types'
import { DEFAULT_OUTPUT_CONFIG, LEGACY_DEFAULT_PERCENT, fromLegacyPercent } from './constants'
import { filterRemovedNodes, normalizeNodeConfig } from './normalize'
import type { WorkflowStore } from './types'

type LegacyNode = Omit<WorkflowNode, 'widthPx'> & { widthPx?: number; widthPercent?: number }
type LegacyWorkflow = Omit<Workflow, 'lastNodeWidthPx' | 'nodes'> & { lastNodeWidthPx?: number; lastNodeWidthPercent?: number; nodes: LegacyNode[] }

export const workflowStorePersistConfig = {
  name: 'clastos-workflows',
  version: 4,
  storage: createJSONStorage(() => electronStorage),
  migrate: (persistedState: unknown) => {
    const store = persistedState as { activeWorkflowId?: string | null; workflows?: LegacyWorkflow[] }
    return {
      activeWorkflowId: store.activeWorkflowId ?? null,
      workflows: (store.workflows ?? []).map((workflow) => filterRemovedNodes({
        ...workflow,
        lastNodeWidthPx: workflow.lastNodeWidthPx ?? fromLegacyPercent(workflow.lastNodeWidthPercent ?? LEGACY_DEFAULT_PERCENT),
        nodes: workflow.nodes.map((node) => ({
          ...node,
          config: normalizeNodeConfig(node.type, node.config),
          outputConfig: { ...DEFAULT_OUTPUT_CONFIG, ...(node.outputConfig ?? {}) },
          widthPx: node.widthPx ?? fromLegacyPercent(node.widthPercent ?? workflow.lastNodeWidthPercent ?? LEGACY_DEFAULT_PERCENT),
        })),
      })),
    }
  },
  partialize: ({ workflows, activeWorkflowId }: WorkflowStore) => ({ workflows, activeWorkflowId }),
}
