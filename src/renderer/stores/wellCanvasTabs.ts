import { getActiveWorkspaceTab } from '../components/activeWorkspaceTab'
import { usePlotInstanceStore } from './plotInstanceStore'
import { useWorkspaceStore } from './workspaceStore'
import { useCanvasStore } from './canvasStore'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readTabCanvasId(config: unknown): string | null {
  if (!isRecord(config)) return null
  const canvasId = config.canvasId
  return typeof canvasId === 'string' && canvasId ? canvasId : null
}

function findTabInLayout(node: unknown, canvasId: string): string | null {
  if (!isRecord(node)) return null
  if (
    node.type === 'tab' &&
    node.component === 'well_canvas' &&
    typeof node.id === 'string' &&
    readTabCanvasId(node.config) === canvasId
  ) {
    return node.id
  }
  const children = Array.isArray(node.children) ? node.children : []
  for (const child of children) {
    const match = findTabInLayout(child, canvasId)
    if (match) return match
  }
  return null
}

/**
 * Finds the workspace tab bound to a canvas, checking live plot instances
 * first and falling back to the persisted layout configs.
 */
export function findWellCanvasDocumentId(canvasId: string): string | null {
  const instance = Object.values(usePlotInstanceStore.getState().instances).find(
    (item) => item.type === 'well_canvas' && item.canvasId === canvasId,
  )
  if (instance) return instance.documentId
  const workspace = useWorkspaceStore.getState()
  const layout = workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout
  return findTabInLayout((layout as unknown as { layout?: unknown } | undefined)?.layout, canvasId)
}

/**
 * Binds a canvas to a workspace tab, writing through to both the layout
 * config (survives reload) and the live plot instance (drives the view).
 */
export function bindCanvasToWellCanvasTab(documentId: string, canvasId: string, canvasName?: string): void {
  const workspace = useWorkspaceStore.getState()
  const plotInstances = usePlotInstanceStore.getState()
  const config = { canvasId }
  workspace.updatePlotInWorkspace(
    documentId,
    canvasName ? { name: canvasName, config } : { config },
  )
  plotInstances.initInstance(documentId, 'well_canvas', config)
  plotInstances.updateInstance(documentId, { canvasId, config: { canvasId } })
}

function isTabBindingValid(documentId: string): boolean {
  const canvasId = usePlotInstanceStore.getState().instances[documentId]?.canvasId
  if (!canvasId) return false
  return useCanvasStore.getState().canvases.some((canvas) => canvas.canvasId === canvasId)
}

/**
 * Opens (or reveals) a workspace tab for the given canvas without disturbing
 * other tabs: an existing tab is focused, an unbound visible well-canvas tab
 * is reused, otherwise a new tab is opened. Returns the tab document id.
 */
export function openWellCanvasTab(canvasId: string, canvasName?: string): string | null {
  const workspace = useWorkspaceStore.getState()
  const name =
    canvasName ??
    useCanvasStore.getState().canvases.find((canvas) => canvas.canvasId === canvasId)?.name ??
    'Well Canvas'

  const existing = findWellCanvasDocumentId(canvasId)
  if (existing) {
    bindCanvasToWellCanvasTab(existing, canvasId, name)
    workspace.focusPlotInWorkspace(existing)
    useCanvasStore.getState().setActiveCanvas(canvasId)
    return existing
  }

  const layout = workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout
  const visible = getActiveWorkspaceTab(layout)
  if (visible?.component === 'well_canvas' && !isTabBindingValid(visible.documentId)) {
    bindCanvasToWellCanvasTab(visible.documentId, canvasId, name)
    useCanvasStore.getState().setActiveCanvas(canvasId)
    return visible.documentId
  }

  const nextDocumentId = workspace.openPlotInWorkspace('well_canvas', { name, config: { canvasId } })
  if (nextDocumentId) {
    bindCanvasToWellCanvasTab(nextDocumentId, canvasId, name)
    useCanvasStore.getState().setActiveCanvas(canvasId)
    return nextDocumentId
  }
  return null
}
