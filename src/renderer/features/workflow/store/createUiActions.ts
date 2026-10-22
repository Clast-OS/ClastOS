import type { SetWorkflowStore, WorkflowStoreUiActions } from './types'

export function createUiActions(set: SetWorkflowStore): Pick<WorkflowStoreUiActions, 'focusRequest' | 'requestNodeFocus' | 'clearNodeFocusRequest'> {
  return {
    focusRequest: null,
    requestNodeFocus: (workflowId, nodeId) => set((state) => ({
      focusRequest: { workflowId, nodeId, token: (state.focusRequest?.token ?? 0) + 1 },
    })),
    clearNodeFocusRequest: () => set({ focusRequest: null }),
  }
}
