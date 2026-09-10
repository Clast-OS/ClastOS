import { fetchBackend } from '../../lib/backendClient';
import { BackendRequestError } from '../../lib/backendErrors';
import type { CanvasDocument } from '../../features/canvas-engine/models';
import type { CanvasState } from './canvasStore.types';
import { SAVE_DEBOUNCE_MS } from './canvasConstants';
import { normalizeCanvasDocument, updateCanvasDocument } from './canvasNormalization';

type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;
type GetState = () => CanvasState;

let _storeSet: SetState;
let _storeGet: GetState;

export const persistedCanvasIds = new Set<string>();
export const lastPersistedSnapshots = new Map<string, string>();
export const saveInFlight = new Map<string, Promise<void>>();
const silentSaveCanvasIds = new Set<string>();

/** Pending debounce timers keyed by canvasId */
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function initStoreRefs(set: SetState, get: GetState): void {
    _storeSet = set;
    _storeGet = get;
}

export function getSetState(): SetState { return _storeSet; }
export function getGetState(): GetState { return _storeGet; }

function getCanvasSnapshot(canvasId: string, get: GetState) {
    const canvas = get().canvases.find((item) => item.canvasId === canvasId);
    if (!canvas) return null;
    return {
        canvas,
        snapshot: JSON.stringify({ name: canvas.name, canvas_json: canvas }),
    };
}

interface PersistedCanvasResponse {
    canvas_id: string;
    name: string;
    canvas_json: CanvasDocument;
}

interface PersistedCanvasSnapshot {
    canvas: CanvasDocument;
    snapshot: string;
}

async function saveSnapshot(
    canvasId: string,
    snapshot: NonNullable<ReturnType<typeof getCanvasSnapshot>>,
): Promise<PersistedCanvasSnapshot> {
    const body = JSON.stringify({ name: snapshot.canvas.name, canvas_json: snapshot.canvas });
    let response: Response;
    if (!persistedCanvasIds.has(canvasId)) {
        response = await fetchBackend('/canvases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ canvas_id: canvasId, name: snapshot.canvas.name, canvas_json: snapshot.canvas }),
        });
    } else {
        try {
            response = await fetchBackend(`/canvases/${canvasId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body,
            });
        } catch (err: unknown) {
            if (!(err instanceof BackendRequestError) || err.status !== 404) throw err;
            response = await fetchBackend('/canvases', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ canvas_id: canvasId, name: snapshot.canvas.name, canvas_json: snapshot.canvas }),
            });
        }
    }
    const persisted = await response.json() as PersistedCanvasResponse;
    const canvas = normalizeCanvasDocument(persisted.canvas_json, persisted.name);
    return {
        canvas,
        snapshot: JSON.stringify({ name: canvas.name, canvas_json: canvas }),
    };
}

export async function persistCanvasDocument(canvasId: string, get: GetState): Promise<void> {
    if (saveInFlight.has(canvasId)) return;
    const initial = getCanvasSnapshot(canvasId, get);
    if (!initial || lastPersistedSnapshots.get(canvasId) === initial.snapshot) return;

    const promise = (async () => {
        const silent = silentSaveCanvasIds.has(canvasId);
        try {
            let snapshot: ReturnType<typeof getCanvasSnapshot> = initial;
            while (snapshot && lastPersistedSnapshots.get(canvasId) !== snapshot.snapshot) {
                const persisted = await saveSnapshot(canvasId, snapshot);
                lastPersistedSnapshots.set(canvasId, persisted.snapshot);
                persistedCanvasIds.add(canvasId);
                _storeSet((s) => silent
                    ? {
                        canvases: updateCanvasDocument(s.canvases, canvasId, () => persisted.canvas),
                        isDirty: { ...s.isDirty, [canvasId]: false },
                    }
                    : {
                        canvases: updateCanvasDocument(s.canvases, canvasId, () => persisted.canvas),
                        saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: 'saved' },
                        isDirty: { ...s.isDirty, [canvasId]: false },
                    });
                const latest = getCanvasSnapshot(canvasId, get);
                snapshot = latest && latest.snapshot !== persisted.snapshot ? latest : null;
            }
        } catch {
            if (!silent) _storeSet((s) => ({
                saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: null },
            }));
            _storeSet((s) => ({
                isDirty: { ...s.isDirty, [canvasId]: true },
            }));
        } finally {
            if (silent) silentSaveCanvasIds.delete(canvasId);
            saveInFlight.delete(canvasId);
            const latest = getCanvasSnapshot(canvasId, get);
            if (latest && lastPersistedSnapshots.get(canvasId) !== latest.snapshot) {
                void persistCanvasDocument(canvasId, get);
            }
        }
    })();
    saveInFlight.set(canvasId, promise);
    await promise;
}

/**
 * Mark a canvas as dirty and schedule an automatic save after SAVE_DEBOUNCE_MS.
 * Rapid successive mutations are collapsed into a single network request.
 */
export function markDirty(canvasId: string, options?: { silent?: boolean }): void {
    if (options?.silent) {
        silentSaveCanvasIds.add(canvasId);
        _storeSet((s) => ({
            isDirty: { ...s.isDirty, [canvasId]: true },
        }));
    } else {
        silentSaveCanvasIds.delete(canvasId);
        _storeSet((s) => ({
            isDirty: { ...s.isDirty, [canvasId]: true },
            saveStatusByCanvasId: { ...s.saveStatusByCanvasId, [canvasId]: 'saving' },
        }));
    }

    // Cancel any existing debounce timer for this canvas and reschedule
    const existing = saveTimers.get(canvasId);
    if (existing !== undefined) clearTimeout(existing);

    const timer = setTimeout(() => {
        saveTimers.delete(canvasId);
        void persistCanvasDocument(canvasId, _storeGet);
    }, SAVE_DEBOUNCE_MS);

    saveTimers.set(canvasId, timer);
}
