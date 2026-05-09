import { useMemo, useRef } from 'react'
import { Model } from 'flexlayout-react'
import type { Workspace } from '../stores/workspaceState'
import { EMPTY_LAYOUT } from './dockingLayoutDefaults'

export function useDockingLayoutModel(workspace: Workspace | undefined) {
  const lastSavedLayoutRef = useRef<string | null>(null)
  const stableModelRef = useRef<Model | null>(null)
  const layoutKey = JSON.stringify(workspace?.layout)
  const model = useMemo(() => {
    if (!workspace) return null
    if (layoutKey === lastSavedLayoutRef.current && stableModelRef.current) {
      return stableModelRef.current
    }
    lastSavedLayoutRef.current = layoutKey
    try {
      stableModelRef.current = Model.fromJson(workspace.layout)
    } catch {
      stableModelRef.current = Model.fromJson(EMPTY_LAYOUT)
    }
    return stableModelRef.current
  }, [layoutKey, workspace])
  return { model, lastSavedLayoutRef }
}
