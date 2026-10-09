import type { StateCreator } from 'zustand'
import { Model, Actions as FlexActions, DockLocation } from 'flexlayout-react'
import type { IJsonModel } from 'flexlayout-react'
import type { WorkspaceState, Workspace } from './workspaceState'
import { defaultLayout } from './workspaceState'
import { getPlotRegistration } from '../plots'
import { destroyStalePlotInstances } from './plotInstanceCleanup'

type Set = Parameters<StateCreator<WorkspaceState>>[0]
type Get = Parameters<StateCreator<WorkspaceState>>[1]
type PlotOptions = { name?: string; config?: unknown }
type LayoutNode = {
  type?: string
  id?: string
  name?: string
  config?: unknown
  children?: LayoutNode[]
  [key: string]: unknown
}

export function createWorkspaceActions(set: Set, get: Get): Pick<WorkspaceState,
  'createWorkspace' | 'deleteWorkspace' | 'renameWorkspace'
  | 'duplicateWorkspace' | 'setActiveWorkspace' | 'updateWorkspaceLayout'
  | 'setExplorerWidth' | 'setPropertiesWidth' | 'toggleExplorer'
  | 'toggleProperties' | 'openPlotInWorkspace' | 'updatePlotInWorkspace'
  | 'focusPlotInWorkspace'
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

    deleteWorkspace: (id: string) => {
      set((state) => {
        const remaining = state.workspaces.filter(w => w.id !== id)
        return {
          workspaces: remaining,
          activeWorkspaceId: state.activeWorkspaceId === id
            ? (remaining[0]?.id ?? null)
            : state.activeWorkspaceId,
        }
      })
      destroyStalePlotInstances()
    },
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

    updateWorkspaceLayout: (id: string, model: IJsonModel) => {
      set((state) => ({
        workspaces: state.workspaces.map(w =>
          w.id === id ? { ...w, layout: model, modifiedAt: Date.now() } : w
        ),
      }))
      destroyStalePlotInstances()
    },

    openPlotInWorkspace: (plotType: string, options) => {
      const state = get()
      const registration = getPlotRegistration(plotType)
      if (!registration) return null

      const workspaceId = state.activeWorkspaceId
      if (!workspaceId) return null

      const workspace = state.workspaces.find(w => w.id === workspaceId)
      if (!workspace) return null

      const model = Model.fromJson(workspace.layout)
      const tabId = `${plotType}-${Date.now()}`
      const config = options === undefined
        ? registration.defaultConfig()
        : Object.prototype.hasOwnProperty.call(options, 'config')
        ? options?.config
        : undefined

      let tabsetId: string | null = null
      model.visitNodes((node) => {
        if (node.getType() === 'tabset' && !tabsetId) {
          tabsetId = node.getId()
        }
      })

      if (tabsetId) {
        model.doAction(FlexActions.addNode({
          type: 'tab', id: tabId,
          name: options?.name ?? registration.displayName, component: plotType, config,
        }, tabsetId, DockLocation.CENTER, -1, true))

        set((s) => ({
          workspaces: s.workspaces.map(w =>
            w.id === workspaceId
              ? { ...w, layout: model.toJson(), modifiedAt: Date.now() }
              : w
          ),
        }))
        return tabId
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
                name: options?.name ?? registration.displayName, component: plotType, config,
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
        return tabId
      }
    },

    updatePlotInWorkspace: (documentId: string, options?: PlotOptions) => {
      const state = get()
      const workspaceId = state.activeWorkspaceId
      if (!workspaceId) return false

      const workspace = state.workspaces.find(w => w.id === workspaceId)
      if (!workspace) return false

      const result = updateLayoutTab(workspace.layout.layout as LayoutNode, documentId, options)
      if (!result.updated) return false

      const nextLayout: IJsonModel = {
        ...workspace.layout,
        layout: result.node as IJsonModel['layout'],
      }
      set((s) => ({
        workspaces: s.workspaces.map(w =>
          w.id === workspaceId
            ? { ...w, layout: nextLayout, modifiedAt: Date.now() }
            : w
        ),
      }))
      return true
    },

    focusPlotInWorkspace: (documentId: string) => {
      const state = get()
      const workspaceId = state.activeWorkspaceId
      if (!workspaceId) return false

      const workspace = state.workspaces.find(w => w.id === workspaceId)
      if (!workspace) return false

      const result = focusLayoutTab(workspace.layout.layout as LayoutNode, documentId)
      if (!result.focused) return false

      const nextLayout: IJsonModel = {
        ...workspace.layout,
        layout: result.node as IJsonModel['layout'],
      }
      set((s) => ({
        workspaces: s.workspaces.map(w =>
          w.id === workspaceId
            ? { ...w, layout: nextLayout, modifiedAt: Date.now() }
            : w
        ),
      }))
      return true
    },

    setExplorerWidth: (w: number) => set({ explorerWidth: Math.max(160, Math.min(480, w)) }),
    setPropertiesWidth: (w: number) => set({ propertiesWidth: Math.max(200, Math.min(520, w)) }),
    toggleExplorer: () => set((s) => ({ explorerCollapsed: !s.explorerCollapsed })),
    toggleProperties: () => set((s) => ({ propertiesCollapsed: !s.propertiesCollapsed })),
  }
}

function updateLayoutTab(node: LayoutNode, documentId: string, options?: PlotOptions): { node: LayoutNode; updated: boolean } {
  if (node.type === 'tab' && node.id === documentId) {
    return {
      node: {
        ...node,
        ...(options?.name ? { name: options.name } : {}),
        ...(Object.prototype.hasOwnProperty.call(options ?? {}, 'config') ? { config: options?.config } : {}),
      },
      updated: true,
    }
  }

  const children = node.children
  if (!children?.length) return { node, updated: false }

  let updated = false
  const nextChildren = children.map((child) => {
    const result = updateLayoutTab(child, documentId, options)
    updated = updated || result.updated
    return result.node
  })
  return updated ? { node: { ...node, children: nextChildren }, updated } : { node, updated: false }
}

function focusLayoutTab(node: LayoutNode, documentId: string): { node: LayoutNode; focused: boolean } {
  if (node.type === 'tab') {
    return { node, focused: node.id === documentId }
  }

  const children = node.children
  if (!children?.length) return { node, focused: false }

  let focusedChildIndex = -1
  let descendantFocused = false
  const nextChildren = children.map((child, index) => {
    const result = focusLayoutTab(child, documentId)
    if (result.focused && focusedChildIndex === -1) {
      focusedChildIndex = index
      descendantFocused = true
    } else if (result.focused) {
      descendantFocused = true
    }
    return result.node
  })

  if (node.type === 'tabset' && focusedChildIndex >= 0) {
    return {
      node: { ...node, active: true, selected: focusedChildIndex, children: nextChildren },
      focused: true,
    }
  }
  if (node.type === 'tabset') {
    return { node: { ...node, active: false, children: nextChildren }, focused: false }
  }
  return descendantFocused
    ? { node: { ...node, children: nextChildren }, focused: true }
    : { node, focused: false }
}
