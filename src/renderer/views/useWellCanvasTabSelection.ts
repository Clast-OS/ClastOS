import { useEffect, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { getActiveWorkspaceTab } from '../components/activeWorkspaceTab'
import { useCanvasStore } from '../stores/canvasStore'
import { usePlotInstanceStore } from '../stores/plotInstanceStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import {
  restoreWellCanvasTabSelection,
  saveWellCanvasTabCursor,
  saveWellCanvasTabSelection,
} from '../stores/wellCanvasTabSelection'

function readActiveWellCanvasTabId(): string | null {
  const workspace = useWorkspaceStore.getState()
  const layout = workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout
  const tab = getActiveWorkspaceTab(layout)
  return tab?.component === 'well_canvas' ? tab.documentId : null
}

/**
 * Scopes canvas selection, cursor, and crosshair state per well-canvas tab.
 *
 * The canvas store stays the single live source of truth, but every discrete
 * selection change is saved into the active tab's plot instance and restored
 * when a tab becomes active — so two open canvases keep their own selection
 * instead of sharing (and clearing) one global selection.
 *
 * Race safety: saves never run on activation changes. Selection is only saved
 * when selection fields change (gated on the *current* active tab read at save
 * time, never a render closure), and activation only ever restores. Cursor
 * depth moves with the mouse, so it is persisted separately on tab switch and
 * unmount rather than on every change.
 */
export function useWellCanvasTabSelection(documentId: string) {
  const activeTabId = useWorkspaceStore((state) => {
    const layout = state.workspaces.find((workspace) => workspace.id === state.activeWorkspaceId)?.layout
    const tab = getActiveWorkspaceTab(layout)
    return tab?.component === 'well_canvas' ? tab.documentId : null
  })
  const boundCanvasId = usePlotInstanceStore((state) => state.instances[documentId]?.canvasId)
  const selection = useCanvasStore(
    useShallow((state) => ({
      selectedTrackId: state.selectedTrackId,
      selectedCurveInstanceId: state.selectedCurveInstanceId,
      selectedCurveInstanceIds: state.selectedCurveInstanceIds,
      selectedCurveSubItem: state.selectedCurveSubItem,
      crosshairEnabled: state.crosshairEnabled,
      isPropertiesPanelOpen: state.isPropertiesPanelOpen,
    })),
  )
  const isActive = activeTabId === documentId
  const wasActiveRef = useRef(isActive)
  const mountedRef = useRef(false)

  useEffect(() => {
    // Skip the mount run: the restore effect below owns initial state, so a
    // rehydrated snapshot is never overwritten with fresh-store defaults.
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    if (readActiveWellCanvasTabId() !== documentId) return
    const canvasId = usePlotInstanceStore.getState().instances[documentId]?.canvasId
    if (!canvasId) return
    saveWellCanvasTabSelection(documentId)
  }, [
    documentId,
    selection.selectedTrackId,
    selection.selectedCurveInstanceId,
    selection.selectedCurveInstanceIds,
    selection.selectedCurveSubItem,
    selection.crosshairEnabled,
    selection.isPropertiesPanelOpen,
  ])

  useEffect(() => {
    if (!isActive || !boundCanvasId) return
    restoreWellCanvasTabSelection(documentId)
  }, [isActive, documentId, boundCanvasId])

  useEffect(() => {
    const wasActive = wasActiveRef.current
    wasActiveRef.current = isActive
    if (wasActive && !isActive) {
      saveWellCanvasTabCursor(documentId)
    }
  }, [isActive, documentId])

  useEffect(() => {
    return () => {
      if (wasActiveRef.current) {
        saveWellCanvasTabCursor(documentId)
      }
    }
  }, [documentId])
}
