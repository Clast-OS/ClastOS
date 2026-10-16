import { useEffect, useMemo, useRef } from 'react'
import { Actions, Model } from 'flexlayout-react'
import type { TabNode } from 'flexlayout-react'
import type { Workspace } from '../stores/workspaceState'
import { EMPTY_LAYOUT } from './dockingLayoutDefaults'

/**
 * Copy a layout tree with every tab's `config` blanked, so the result changes
 * only when the layout *structure* changes (tabs added/removed/moved, sizes).
 */
function stripTabConfigs(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripTabConfigs)
  if (!node || typeof node !== 'object') return node
  const record = node as Record<string, unknown>
  const copy: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(record)) {
    copy[key] = key === 'config' && record.type === 'tab' ? null : stripTabConfigs(value)
  }
  return copy
}

function collectTabs(node: unknown, visit: (tab: Record<string, unknown>) => void): void {
  if (!node || typeof node !== 'object') return
  const record = node as Record<string, unknown>
  if (record.type === 'tab') {
    visit(record)
    return
  }
  const children = Array.isArray(record.children) ? record.children : []
  for (const child of children) collectTabs(child, visit)
}

/**
 * Keep a stable flexlayout Model for the active workspace.
 *
 * Swapping the model prop re-creates every pane, so the model is rebuilt only
 * when the layout *structure* changes. Config-only changes are applied to the
 * live model in place via `Actions.updateNodeAttributes`, keeping
 * `node.getConfig()` (the `config` prop the factory passes to plots) in sync
 * with the workspace store without remounting anything.
 */
export function useDockingLayoutModel(workspace: Workspace | undefined) {
  const lastSavedLayoutRef = useRef<string | null>(null)
  const stableModelRef = useRef<Model | null>(null)
  const builtForRef = useRef<{ workspaceId: string | null; structureKey: string | null }>({
    workspaceId: null,
    structureKey: null,
  })

  const fullKey = useMemo(() => (workspace ? JSON.stringify(workspace.layout) : null), [workspace])
  const structureKey = useMemo(
    () => (workspace ? JSON.stringify(stripTabConfigs(workspace.layout)) : null),
    [workspace],
  )

  const model = useMemo(() => {
    if (!workspace || fullKey === null || structureKey === null) return null
    if (
      stableModelRef.current
      && structureKey === builtForRef.current.structureKey
      && workspace.id === builtForRef.current.workspaceId
    ) {
      return stableModelRef.current
    }
    builtForRef.current = { workspaceId: workspace.id, structureKey }
    lastSavedLayoutRef.current = fullKey
    try {
      stableModelRef.current = Model.fromJson(workspace.layout)
    } catch {
      stableModelRef.current = Model.fromJson(EMPTY_LAYOUT)
    }
    return stableModelRef.current
  }, [fullKey, structureKey, workspace])

  // Push store-side config edits into the live model (same model instance).
  useEffect(() => {
    const current = stableModelRef.current
    if (!current || !workspace || fullKey === null) return
    const updates: Array<{ id: string; config: unknown }> = []
    collectTabs(workspace.layout.layout, (tab) => {
      const id = typeof tab.id === 'string' ? tab.id : null
      if (!id) return
      const node = current.getNodeById(id) as TabNode | undefined
      if (!node || typeof node.getConfig !== 'function') return
      if (JSON.stringify(node.getConfig() ?? null) !== JSON.stringify(tab.config ?? null)) {
        updates.push({ id, config: tab.config ?? {} })
      }
    })
    if (updates.length === 0) return
    lastSavedLayoutRef.current = fullKey
    for (const update of updates) {
      current.doAction(Actions.updateNodeAttributes(update.id, { config: update.config }))
    }
  }, [fullKey, workspace])

  return { model, lastSavedLayoutRef }
}
