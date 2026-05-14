import type { StateCreator } from 'zustand'
import { Model, Actions as FlexActions, DockLocation } from 'flexlayout-react'
import type { IJsonModel } from 'flexlayout-react'
import type { WorkspaceState, Workspace } from './workspaceState'
import { defaultLayout } from './workspaceState'
import { getPlotRegistration } from '../plots'

type Set = Parameters<StateCreator<WorkspaceState>>[0]
type Get = Parameters<StateCreator<WorkspaceState>>[1]

export function createWorkspaceActions(set: Set, get: Get): Pick<WorkspaceState,
  'createWorkspace' | 'deleteWorkspace' | 'renameWorkspace'
  | 'duplicateWorkspace' | 'setActiveWorkspace' | 'updateWorkspaceLayout'
  | 'setExplorerWidth' | 'setPropertiesWidth' | 'toggleExplorer'
  | 'toggleProperties' | 'openPlotInWorkspace'
> {
  return {
    createWorkspace: (name: string) => set((state) => {
      const ws: Workspace = {
        id: `ws-${Date.now()}`, name,
        layout: defaultLayout(),
        createdAt: Date.now(), modifiedAt: Date.now(),
      }
      return { workspaces: [...state.workspaces, ws], activeWorkspaceId: ws.id }
    }),

    deleteWorkspace: (id: string) => set((state) => {
      const remaining = state.workspaces.filter(w => w.id !== id)
      return {
        workspaces: remaining,
        activeWorkspaceId: state.activeWorkspaceId === id
          ? (remaining[0]?.id ?? null)
          : state.activeWorkspaceId,
      }
    }),

    renameWorkspace: (id: string, name: string) => set((state) => ({
      workspaces: state.workspaces.map(w =>
        w.id === id ? { ...w, name, modifiedAt: Date.now() } : w
      ),
    })),

    duplicateWorkspace: (id: string) => set((state) => {
      const src = state.workspaces.find(w => w.id === id)
      if (!src) return state
      const dup: Workspace = {
        ...src, id: `ws-${Date.now()}`, name: `${src.name} (copy)`,
        layout: JSON.parse(JSON.stringify(src.layout)),
        createdAt: Date.now(), modifiedAt: Date.now(),
      }
      return { workspaces: [...state.workspaces, dup], activeWorkspaceId: dup.id }
    }),

    setActiveWorkspace: (id: string) => set({ activeWorkspaceId: id }),

    updateWorkspaceLayout: (id: string, model: IJsonModel) => set((state) => ({
      workspaces: state.workspaces.map(w =>
        w.id === id ? { ...w, layout: model, modifiedAt: Date.now() } : w
      ),
    })),

    openPlotInWorkspace: (plotType: string, options) => {
      const state = get()
      const registration = getPlotRegistration(plotType)
      if (!registration) return

      const workspaceId = state.activeWorkspaceId
      if (!workspaceId) return

      const workspace = state.workspaces.find(w => w.id === workspaceId)
      if (!workspace) return

      const model = Model.fromJson(workspace.layout)
      const tabId = `${plotType}-${Date.now()}`

      let tabsetId: string | null = null
      model.visitNodes((node) => {
        if (node.getType() === 'tabset' && !tabsetId) {
          tabsetId = node.getId()
        }
      })

      if (tabsetId) {
        model.doAction(FlexActions.addNode({
          type: 'tab', id: tabId,
          name: options?.name ?? registration.displayName, component: plotType, config: options?.config,
        }, tabsetId, DockLocation.CENTER, -1, true))

        set((s) => ({
          workspaces: s.workspaces.map(w =>
            w.id === workspaceId
              ? { ...w, layout: model.toJson(), modifiedAt: Date.now() }
              : w
          ),
        }))
      } else {
        const newLayout: IJsonModel = {
          global: workspace.layout.global ?? {},
          borders: [],
          layout: {
            type: 'row', weight: 100,
            children: [{
              type: 'tabset', weight: 100, active: true,
              children: [{
                type: 'tab', id: tabId,
                name: options?.name ?? registration.displayName, component: plotType, config: options?.config,
              }],
            }],
          },
        }
        set((s) => ({
          workspaces: s.workspaces.map(w =>
            w.id === workspaceId
              ? { ...w, layout: newLayout, modifiedAt: Date.now() }
              : w
          ),
        }))
      }
    },

    setExplorerWidth: (w: number) => set({ explorerWidth: Math.max(160, Math.min(480, w)) }),
    setPropertiesWidth: (w: number) => set({ propertiesWidth: Math.max(200, Math.min(520, w)) }),
    toggleExplorer: () => set((s) => ({ explorerCollapsed: !s.explorerCollapsed })),
    toggleProperties: () => set((s) => ({ propertiesCollapsed: !s.propertiesCollapsed })),
  }
}
