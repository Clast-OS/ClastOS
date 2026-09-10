import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { electronStorage } from '../lib/electronStorage'
import type { WorkspaceState } from './workspaceState'
import { defaultWorkspaceState } from './workspaceState'
import { createWorkspaceActions } from './workspaceActions'

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      ...defaultWorkspaceState(),
      ...createWorkspaceActions(set, get),
    }),
    {
      name: 'clastos-workspace-v2',
      storage: createJSONStorage(() => electronStorage),
      version: 6,
      migrate: () => defaultWorkspaceState(),
      partialize: (s) => ({
        workspaces: s.workspaces,
        activeWorkspaceId: s.activeWorkspaceId,
        explorerWidth: s.explorerWidth,
        propertiesWidth: s.propertiesWidth,
        explorerCollapsed: s.explorerCollapsed,
        propertiesCollapsed: s.propertiesCollapsed,
      }),
    }
  )
)

if (typeof window !== 'undefined') {
  ;(window as unknown as { __workspaceStore: typeof useWorkspaceStore }).__workspaceStore = useWorkspaceStore
}

export type { Workspace } from './workspaceState'
