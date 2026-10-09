import { usePlotInstanceStore } from './plotInstanceStore'
import { useWorkspaceStore } from './workspaceStore'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function collectTabIds(node: unknown, ids: Set<string>): void {
  if (!isRecord(node)) return
  if (node.type === 'tab' && typeof node.id === 'string') ids.add(node.id)
  const children = Array.isArray(node.children) ? node.children : []
  children.forEach((child) => collectTabIds(child, ids))
}

/**
 * Collects every tab id referenced by any workspace layout. Tabs are global
 * across workspaces, so an instance is only stale when no workspace references
 * it — this keeps workspace switching (layouts swap, tabs persist) safe.
 */
export function collectWorkspaceTabIds(): Set<string> {
  const ids = new Set<string>()
  const { workspaces } = useWorkspaceStore.getState()
  workspaces.forEach((workspace) => {
    collectTabIds((workspace.layout as unknown as { layout?: unknown } | undefined)?.layout, ids)
  })
  return ids
}

/**
 * Destroys plot instances whose tabs no longer exist in any workspace (closed
 * tabs, deleted workspaces). Without this, closed well-canvas tabs keep
 * claiming their canvas ids and starve new tabs of reusable canvases.
 * Returns the destroyed document ids.
 */
export function destroyStalePlotInstances(): string[] {
  const liveTabIds = collectWorkspaceTabIds()
  const instances = usePlotInstanceStore.getState().instances
  const stale = Object.keys(instances).filter((documentId) => !liveTabIds.has(documentId))
  stale.forEach((documentId) => usePlotInstanceStore.getState().destroyInstance(documentId))
  return stale
}
