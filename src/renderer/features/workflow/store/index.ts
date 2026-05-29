import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createWorkflowStoreState } from './createState'
import { workflowStorePersistConfig } from './persistConfig'
import type { WorkflowStore } from './types'

export const useWorkflowStore = create<WorkflowStore>()(persist(createWorkflowStoreState, workflowStorePersistConfig))

declare global {
  interface Window { __workflowStore?: typeof useWorkflowStore }
}

if (typeof window !== 'undefined') window.__workflowStore = useWorkflowStore
