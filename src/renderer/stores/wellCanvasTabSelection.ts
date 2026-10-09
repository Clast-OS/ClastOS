import { useCanvasStore } from './canvasStore'
import { usePlotInstanceStore, type WellCanvasCurveSubItem } from './plotInstanceStore'

export interface WellCanvasSelectionSnapshot {
  selectedTrackId: string | null
  selectedCurveInstanceId: string | null
  selectedCurveInstanceIds: string[]
  selectedCurveSubItem: WellCanvasCurveSubItem
  cursorDepth: number | null
  crosshairEnabled: boolean
  isPropertiesPanelOpen: boolean
}

export function readCanvasSelectionSnapshot(): WellCanvasSelectionSnapshot {
  const state = useCanvasStore.getState()
  return {
    selectedTrackId: state.selectedTrackId,
    selectedCurveInstanceId: state.selectedCurveInstanceId,
    selectedCurveInstanceIds: [...state.selectedCurveInstanceIds],
    selectedCurveSubItem: state.selectedCurveSubItem,
    cursorDepth: state.cursorDepth,
    crosshairEnabled: state.crosshairEnabled,
    isPropertiesPanelOpen: state.isPropertiesPanelOpen,
  }
}

/**
 * Reads the persisted snapshot for a tab. Returns null when the tab has no
 * instance or predates per-tab selection (all fields undefined) — callers
 * must leave the live store untouched in that case.
 */
export function readTabSelectionSnapshot(documentId: string): WellCanvasSelectionSnapshot | null {
  const instance = usePlotInstanceStore.getState().instances[documentId]
  if (!instance || instance.type !== 'well_canvas') return null
  if (
    instance.selectedTrackId === undefined &&
    instance.selectedCurveInstanceId === undefined &&
    instance.selectedCurveInstanceIds === undefined &&
    instance.selectedCurveSubItem === undefined &&
    instance.cursorDepth === undefined &&
    instance.crosshairEnabled === undefined &&
    instance.isPropertiesPanelOpen === undefined
  ) {
    return null
  }
  return {
    selectedTrackId: instance.selectedTrackId ?? null,
    selectedCurveInstanceId: instance.selectedCurveInstanceId ?? null,
    selectedCurveInstanceIds: instance.selectedCurveInstanceIds ? [...instance.selectedCurveInstanceIds] : [],
    selectedCurveSubItem: instance.selectedCurveSubItem ?? null,
    cursorDepth: instance.cursorDepth ?? null,
    crosshairEnabled: instance.crosshairEnabled ?? true,
    isPropertiesPanelOpen: instance.isPropertiesPanelOpen ?? false,
  }
}

export function selectionSnapshotsEqual(left: WellCanvasSelectionSnapshot, right: WellCanvasSelectionSnapshot): boolean {
  return (
    left.selectedTrackId === right.selectedTrackId &&
    left.selectedCurveInstanceId === right.selectedCurveInstanceId &&
    left.selectedCurveSubItem === right.selectedCurveSubItem &&
    left.cursorDepth === right.cursorDepth &&
    left.crosshairEnabled === right.crosshairEnabled &&
    left.isPropertiesPanelOpen === right.isPropertiesPanelOpen &&
    left.selectedCurveInstanceIds.length === right.selectedCurveInstanceIds.length &&
    left.selectedCurveInstanceIds.every((id, index) => id === right.selectedCurveInstanceIds[index])
  )
}

/**
 * Persists the live canvas selection into a tab's instance. Cursor depth is
 * only included on explicit switch/unmount saves — it moves with the mouse
 * and must not spam the persisted instance store. Skips (returns false) when
 * the tab has no instance yet or nothing changed.
 */
export function saveWellCanvasTabSelection(
  documentId: string,
  options?: { includeCursor?: boolean },
): boolean {
  const instances = usePlotInstanceStore.getState().instances
  if (!instances[documentId] || instances[documentId]?.type !== 'well_canvas') return false
  const live = readCanvasSelectionSnapshot()
  const previous = readTabSelectionSnapshot(documentId)
  const next: WellCanvasSelectionSnapshot = options?.includeCursor
    ? live
    : { ...live, cursorDepth: previous?.cursorDepth ?? null }
  if (previous && selectionSnapshotsEqual(previous, next)) return false
  usePlotInstanceStore.getState().updateInstance(documentId, { ...next })
  return true
}

/**
 * Persists only the cursor depth into a tab's instance. Used on tab switch
 * and unmount so cursor restore keeps working without the selection write
 * (which would race with the newly activated tab's restore).
 */
export function saveWellCanvasTabCursor(documentId: string): boolean {
  const instance = usePlotInstanceStore.getState().instances[documentId]
  if (!instance || instance.type !== 'well_canvas') return false
  const cursorDepth = useCanvasStore.getState().cursorDepth
  if ((instance.cursorDepth ?? null) === cursorDepth) return false
  usePlotInstanceStore.getState().updateInstance(documentId, { cursorDepth })
  return true
}

/**
 * Restores a tab's persisted selection into the live canvas store. No-op
 * (returns false) when the tab has no instance or no snapshot yet.
 */
export function restoreWellCanvasTabSelection(documentId: string): boolean {
  const snapshot = readTabSelectionSnapshot(documentId)
  if (!snapshot) return false
  useCanvasStore.setState({ ...snapshot })
  return true
}
