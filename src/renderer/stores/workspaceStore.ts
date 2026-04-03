// src/renderer/stores/workspaceStore.ts
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { IJsonModel } from 'flexlayout-react'
import { Model, Actions, DockLocation } from 'flexlayout-react'
import { electronStorage } from '../lib/electronStorage'
import { getPlotRegistration } from '../plots'

const DEFAULT_PANE_ID = 'pane-default'

const DEFAULT_LAYOUT: IJsonModel = {
  global: {
    tabEnableClose: true,
    tabSetEnableMaximize: false,
    splitterSize: 4,
    tabSetEnableTabStrip: true,
    tabEnableDrag: true,
    tabEnableRename: true,
  },
  borders: [],
  layout: {
    type: 'row',
    weight: 100,
    children: [{
      type: 'tabset',
      id: 'tabset-default',
      weight: 100,
      active: true,
      children: [],
    }],
  },
}

export interface Workspace {
  id: string
  name: string
  layout: IJsonModel
  createdAt: number
  modifiedAt: number
}

export interface WorkspaceState {
  workspaces: Workspace[]
  activeWorkspaceId: string | null
  explorerWidth: number
  propertiesWidth: number
  explorerCollapsed: boolean
  propertiesCollapsed: boolean
  createWorkspace: (name: string) => void
  deleteWorkspace: (id: string) => void
  renameWorkspace: (id: string, name: string) => void
  duplicateWorkspace: (id: string) => void
  setActiveWorkspace: (id: string) => void
  updateWorkspaceLayout: (id: string, model: IJsonModel) => void
  setExplorerWidth: (w: number) => void
  setPropertiesWidth: (w: number) => void
  toggleExplorer: () => void
  toggleProperties: () => void
  openPlotInWorkspace: (plotType: string, workspaceId?: string) => void
}

const defaultState = () => ({
  workspaces: [{
    id: DEFAULT_PANE_ID,
    name: 'Pane 1',
    layout: DEFAULT_LAYOUT,
    createdAt: Date.now(),
    modifiedAt: Date.now(),
  }],
  activeWorkspaceId: DEFAULT_PANE_ID,
  explorerWidth: 220,
  propertiesWidth: 280,
  explorerCollapsed: false,
  propertiesCollapsed: false,
})

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      ...defaultState(),

      createWorkspace: (name: string) => set((state) => {
        const ws: Workspace = {
          id: `ws-${Date.now()}`,
          name,
          layout: DEFAULT_LAYOUT,
          createdAt: Date.now(),
          modifiedAt: Date.now(),
        }
        return {
          workspaces: [...state.workspaces, ws],
          activeWorkspaceId: ws.id,
        }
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
          ...src,
          id: `ws-${Date.now()}`,
          name: `${src.name} (copy)`,
          layout: JSON.parse(JSON.stringify(src.layout)),
          createdAt: Date.now(),
          modifiedAt: Date.now(),
        }
        return { workspaces: [...state.workspaces, dup], activeWorkspaceId: dup.id }
      }),

      setActiveWorkspace: (id: string) => set({ activeWorkspaceId: id }),

      updateWorkspaceLayout: (id: string, model: IJsonModel) => set((state) => ({
        workspaces: state.workspaces.map(w =>
          w.id === id ? { ...w, layout: model, modifiedAt: Date.now() } : w
        ),
      })),

      openPlotInWorkspace: (plotType: string) => {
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
          model.doAction(Actions.addNode({
            type: 'tab',
            id: tabId,
            name: registration.displayName,
            component: plotType,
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
              type: 'row',
              weight: 100,
              children: [{
                type: 'tabset',
                weight: 100,
                active: true,
                children: [{
                  type: 'tab',
                  id: tabId,
                  name: registration.displayName,
                  component: plotType,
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
    }),
    {
      name: 'clastos-workspace-v2',
      storage: createJSONStorage(() => electronStorage),
      version: 5,
      migrate: () => defaultState(),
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
  ;(window as any).__workspaceStore = useWorkspaceStore
}
