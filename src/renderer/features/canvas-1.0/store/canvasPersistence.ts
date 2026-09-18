import { saveCanvasRecord } from '../api';
import type { CanvasDocument } from '../types';

const SAVE_DEBOUNCE_MS = 2000;

export interface Canvas1PersistStateSlice {
  documents: CanvasDocument[];
  names: Record<string, string>;
  dirty: Record<string, boolean>;
  saveStatus: Record<string, 'saving' | 'saved' | null>;
  error: string | null;
}

type Canvas1PersistGet = () => Canvas1PersistStateSlice;
type Canvas1PersistSet = (
  partial:
    | Partial<Canvas1PersistStateSlice>
    | ((state: Canvas1PersistStateSlice) => Partial<Canvas1PersistStateSlice>),
) => void;

const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const inFlightSaves = new Set<string>();
/** Canvases known to exist server-side; drives POST-first for new canvases. */
const persistedCanvasIds = new Set<string>();

export function rememberPersistedCanvasIds(ids: string[]): void {
  for (const id of ids) persistedCanvasIds.add(id);
}

function armSaveTimer(
  get: Canvas1PersistGet,
  set: Canvas1PersistSet,
  canvasId: string,
): void {
  const existing = saveTimers.get(canvasId);
  if (existing) clearTimeout(existing);
  saveTimers.set(
    canvasId,
    setTimeout(() => {
      saveTimers.delete(canvasId);
      void persistCanvas(get, set, canvasId);
    }, SAVE_DEBOUNCE_MS),
  );
}

export function markDirty(
  get: Canvas1PersistGet,
  set: Canvas1PersistSet,
  canvasId: string,
): void {
  set((s) => ({
    dirty: { ...s.dirty, [canvasId]: true },
    saveStatus: { ...s.saveStatus, [canvasId]: 'saving' },
  }));
  armSaveTimer(get, set, canvasId);
}

/**
 * Persist the canvas, draining any edits that arrive mid-save.
 *
 * Terminates: the loop only continues when a real markDirty happened since
 * the previous save. The in-flight guard collapses concurrent triggers
 * (debounce timer, saveNow, mid-save edits) into one chain.
 */
export async function persistCanvas(
  get: Canvas1PersistGet,
  set: Canvas1PersistSet,
  canvasId: string,
): Promise<void> {
  if (inFlightSaves.has(canvasId)) return;
  inFlightSaves.add(canvasId);
  try {
    for (;;) {
      const state = get();
      const doc = state.documents.find((d) => d.canvasId === canvasId);
      if (!doc) return;
      // Consume the flag before saving: edits made during the request
      // re-mark it and keep the drain loop going, nothing else does.
      set((s) => ({ dirty: { ...s.dirty, [canvasId]: false } }));
      try {
        await saveCanvasRecord(
          canvasId,
          state.names[canvasId] ?? 'Canvas 1.0',
          doc,
          persistedCanvasIds.has(canvasId) ? 'update' : 'create',
        );
        persistedCanvasIds.add(canvasId);
      } catch {
        set((s) => ({
          saveStatus: { ...s.saveStatus, [canvasId]: null },
          error: 'Could not save canvas.',
        }));
        return;
      }
      if (!get().dirty[canvasId]) {
        set((s) => ({
          saveStatus: { ...s.saveStatus, [canvasId]: 'saved' },
        }));
        return;
      }
    }
  } finally {
    inFlightSaves.delete(canvasId);
    // Edits that landed during the final request get a debounced save.
    if (get().dirty[canvasId]) armSaveTimer(get, set, canvasId);
  }
}

export function cancelSaveTimer(canvasId: string): void {
  const existing = saveTimers.get(canvasId);
  if (existing) clearTimeout(existing);
  saveTimers.delete(canvasId);
}

export function clearAllSaveTimers(): void {
  for (const timer of saveTimers.values()) clearTimeout(timer);
  saveTimers.clear();
}
