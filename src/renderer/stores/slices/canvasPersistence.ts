import { fetchBackend } from '../../lib/backendClient';
import { BackendRequestError } from '../../lib/backendErrors';
import type { CanvasState } from './canvasStore.types';
import { SAVE_DEBOUNCE_MS } from './canvasConstants';

type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;
type GetState = () => CanvasState;

let _storeSet: SetState;
let _storeGet: GetState;

export const saveTimers = new Map<string, number>();
export const persistedCanvasIds = new Set<string>();
export const saveFlashTimers = new Map<string, number>();
export const lastPersistedSnapshots = new Map<string, string>();
export const saveInFlight = new Map<string, Promise<void>>();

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
            }));
            const flashTimer = saveFlashTimers.get(canvasId);
            if (flashTimer) window.clearTimeout(flashTimer);
            saveFlashTimers.set(canvasId, window.setTimeout(() => {
                _storeSet((s) => ({
                    saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: null },
                }));
                saveFlashTimers.delete(canvasId);
            }, 2000));
        } catch (err: unknown) {
            // If canvas doesn't exist yet → create it via POST
            if (err instanceof BackendRequestError && err.status === 404) {
                try {
                    await fetchBackend('/canvases', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name: canvas.name, canvas_json: canvas }),
                    });
                    lastPersistedSnapshots.set(canvasId, snapshot);
                    persistedCanvasIds.add(canvasId);
                    _storeSet((s) => ({
                        saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: 'saved' },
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

export function scheduleCanvasSave(canvasId: string, get: GetState): void {
    const existing = saveTimers.get(canvasId);
    if (existing) window.clearTimeout(existing);
    _storeSet((s) => ({
        saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: 'saving' },
    }));
    saveTimers.set(canvasId, window.setTimeout(() => {
        saveTimers.delete(canvasId);
        void persistCanvasDocument(canvasId, get);
    }, SAVE_DEBOUNCE_MS));
}
