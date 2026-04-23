import { fetchBackend } from '../../lib/backendClient';
import { BackendRequestError } from '../../lib/backendErrors';
import type { CanvasState } from './canvasStore.types';
import { SAVE_DEBOUNCE_MS } from './canvasConstants';

type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;
type GetState = () => CanvasState;

let _storeSet: SetState;
let _storeGet: GetState;

export const persistedCanvasIds = new Set<string>();
export const lastPersistedSnapshots = new Map<string, string>();
export const saveInFlight = new Map<string, Promise<void>>();

/** Pending debounce timers keyed by canvasId */
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function initStoreRefs(set: SetState, get: GetState): void {
    _storeSet = set;
    _storeGet = get;
}

export function getSetState(): SetState { return _storeSet; }
export function getGetState(): GetState { return _storeGet; }

export async function persistCanvasDocument(canvasId: string, get: GetState): Promise<void> {
    if (saveInFlight.has(canvasId)) return;
    const canvas = get().canvases.find((c) => c.canvasId === canvasId);
    if (!canvas) return;
    const snapshot = JSON.stringify({ name: canvas.name, canvas_json: canvas });
    const prev = lastPersistedSnapshots.get(canvasId);
    if (prev === snapshot) return;

    const promise = (async () => {
        try {
            await fetchBackend(`/canvases/${canvasId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: canvas.name, canvas_json: canvas }),
            });
            lastPersistedSnapshots.set(canvasId, snapshot);
            persistedCanvasIds.add(canvasId);
            _storeSet((s) => ({
                saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: 'saved' },
                isDirty: { ...s.isDirty, [canvasId]: false },
            }));
        } catch (err: unknown) {
            if (err instanceof BackendRequestError && err.status === 404) {
                try {
                    await fetchBackend('/canvases', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ canvas_id: canvasId, name: canvas.name, canvas_json: canvas }),
                    });
                    lastPersistedSnapshots.set(canvasId, snapshot);
                    persistedCanvasIds.add(canvasId);
                    _storeSet((s) => ({
                        saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: 'saved' },
                        isDirty: { ...s.isDirty, [canvasId]: false },
                    }));
                } catch {
                    _storeSet((s) => ({
                        saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: null },
                    }));
                }
            } else {
                _storeSet((s) => ({
                    saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: null },
                }));
            }
        } finally {
            saveInFlight.delete(canvasId);
        }
    })();
    saveInFlight.set(canvasId, promise);
    await promise;
}

/**
 * Mark a canvas as dirty and schedule an automatic save after SAVE_DEBOUNCE_MS.
 * Rapid successive mutations are collapsed into a single network request.
 */
export function markDirty(canvasId: string): void {
    _storeSet((s) => ({
        isDirty: { ...s.isDirty, [canvasId]: true },
        saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: 'saving' },
    }));

    // Cancel any existing debounce timer for this canvas and reschedule
    const existing = saveTimers.get(canvasId);
    if (existing !== undefined) clearTimeout(existing);

    const timer = setTimeout(() => {
        saveTimers.delete(canvasId);
        void persistCanvasDocument(canvasId, _storeGet);
    }, SAVE_DEBOUNCE_MS);

    saveTimers.set(canvasId, timer);
}
