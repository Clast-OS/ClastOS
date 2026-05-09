import { useCallback, useEffect, useRef } from 'react'
import { Actions, Model } from 'flexlayout-react'
import type { Action, IJsonModel } from 'flexlayout-react'
import { useWorkspaceStore } from '../stores/workspaceStore'

const SAVE_DELAY_MS = 180

export function isDeferredLayoutAction(action: Action) {
  return action.type === Actions.ADJUST_WEIGHTS || action.type === Actions.ADJUST_BORDER_SPLIT
}

export function useDockingLayoutSave(workspaceId: string | undefined, lastSavedLayoutRef: React.MutableRefObject<string | null>) {
  const updateWorkspaceLayout = useWorkspaceStore((s) => s.updateWorkspaceLayout)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingRef = useRef<{ id: string; json: IJsonModel } | null>(null)
  const flush = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    const pending = pendingRef.current
    pendingRef.current = null
    if (pending) updateWorkspaceLayout(pending.id, pending.json)
  }, [updateWorkspaceLayout])
  useEffect(() => flush, [flush])
  return useCallback((model: Model, action: Action) => {
    if (!workspaceId) return
    const json = model.toJson()
    const key = JSON.stringify(json)
    if (key === lastSavedLayoutRef.current) return
    lastSavedLayoutRef.current = key
    pendingRef.current = { id: workspaceId, json }
    if (!isDeferredLayoutAction(action)) {
      flush()
      return
    }
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flush, SAVE_DELAY_MS)
  }, [flush, lastSavedLayoutRef, workspaceId])
}
