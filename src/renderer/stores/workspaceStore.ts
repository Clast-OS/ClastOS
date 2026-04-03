// src/renderer/stores/workspaceStore.ts
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { IJsonModel } from 'flexlayout-react'
import { Model, Actions, DockLocation, TabSetNode } from 'flexlayout-react'
import { electronStorage } from '../lib/electronStorage'
import { getPlotRegistration } from '../plots'

function defaultLayout(): IJsonModel {
  return {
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
      children: [{ type: 'tabset', weight: 100, children: [] }],
    },
  }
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

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      workspaces: [],
      activeWorkspaceId: null,
      explorerWidth: 220,
      propertiesWidth: 280,
      explorerCollapsed: false,
      propertiesCollapsed: false,

      createWorkspace: (name: string) => set((state) => {
        const ws: Workspace = {
          id: `ws-${Date.now()}`,
          name,
          layout: defaultLayout(),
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

      openPlotInWorkspace: (plotType: string, workspaceId?: string) => {
        console.log('[plot] openPlotInWorkspace called', plotType)
        const store = get()
        console.log('[plot] activeWorkspaceId:', store.activeWorkspaceId)
        console.log('[plot] workspaces count:', store.workspaces.length)

        const targetId = workspaceId ?? store.activeWorkspaceId
        if (!targetId) { console.error('[plot] NO TARGET ID — abort'); return }
        const workspace = store.workspaces.find(w => w.id === targetId)
        console.log('[plot] found workspace:', workspace?.name)
        if (!workspace) { console.error('[plot] NO WORKSPACE FOUND — abort'); return }
        const registration = getPlotRegistration(plotType)
        console.log('[plot] registration:', registration?.displayName)
        if (!registration) { console.error('[plot] NO REGISTRATION — abort'); return }

        try {
          const model = Model.fromJson(workspace.layout)
          console.log('[plot] model created OK')

          let targetTabset = model.getActiveTabset()
          console.log('[plot] activeTabset:', targetTabset?.getId())

          if (!targetTabset) {
            model.visitNodes((node) => {
              if (node.getType() === 'tabset' && !targetTabset) {
                targetTabset = node as TabSetNode
              }
            })
            console.log('[plot] found tabset by scan:', (targetTabset as TabSetNode | undefined)?.getId())
          }

          const newTabJson = {
            type: 'tab',
            name: registration.displayName,
            component: plotType,
            config: registration.defaultConfig(),
          }

          if (targetTabset) {
            model.doAction(Actions.addNode(newTabJson, targetTabset.getId(), DockLocation.CENTER, -1))
            console.log('[plot] tab added to existing tabset')
          } else {
            const root = model.getRoot()
            const children = root.getChildren()
            if (children.length > 0) {
              const firstRow = children[0]
              model.doAction(Actions.addNode({ type: 'tabset', children: [newTabJson] }, firstRow.getId(), DockLocation.CENTER, -1))
              console.log('[plot] tabset+tab added to root row')
            } else {
              console.error('[plot] NO ROOT ROW — cannot add')
            }
          }

          const newLayout = model.toJson()
          console.log('[plot] new layout computed, updating store')

          set((state) => ({
            workspaces: state.workspaces.map(w =>
              w.id === workspace.id
                ? { ...w, layout: newLayout, modifiedAt: Date.now() }
                : w
            ),
          }))
          console.log('[plot] store updated')
        } catch (err) {
          console.error('[plot] ERROR in openPlotInWorkspace:', err)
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
      version: 1,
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
