import type { IJsonModel } from 'flexlayout-react'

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
  openPlotInWorkspace: (
    plotType: string,
    options?: { name?: string; config?: unknown }
  ) => string | null
  focusPlotInWorkspace: (documentId: string) => boolean
  updatePlotInWorkspace: (
    documentId: string,
    options?: { name?: string; config?: unknown }
  ) => boolean
}

export const DEFAULT_PANE_ID = 'pane-default'

export function defaultLayout(): IJsonModel {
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
      children: [{
        type: 'tabset',
        id: 'tabset-default',
        weight: 100,
        active: true,
        children: [],
      }],
    },
  }
}

export function defaultWorkspaceState(): Omit<WorkspaceState, keyof Actions> {
  return {
    workspaces: [{
      id: DEFAULT_PANE_ID,
      name: 'Pane 1',
      layout: defaultLayout(),
      createdAt: Date.now(),
      modifiedAt: Date.now(),
    }],
    activeWorkspaceId: DEFAULT_PANE_ID,
    explorerWidth: 220,
    propertiesWidth: 280,
    explorerCollapsed: false,
    propertiesCollapsed: false,
  }
}

type Actions = Pick<WorkspaceState,
  'createWorkspace' | 'deleteWorkspace' | 'renameWorkspace'
  | 'duplicateWorkspace' | 'setActiveWorkspace' | 'updateWorkspaceLayout'
  | 'setExplorerWidth' | 'setPropertiesWidth' | 'toggleExplorer'
  | 'toggleProperties' | 'openPlotInWorkspace' | 'updatePlotInWorkspace'
  | 'focusPlotInWorkspace'
>
