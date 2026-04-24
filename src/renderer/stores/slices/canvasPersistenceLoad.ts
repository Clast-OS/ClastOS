import { fetchBackendJson } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import {
    lastPersistedSnapshots,
    normalizeCanvasDocument,
    persistedCanvasIds,
} from './canvasHelpers';


interface CanvasApiResponse {
    canvas_id: string;
    name: string;
    canvas_json: import('../../features/canvas-engine/models').CanvasDocument;
}

type GetState = () => CanvasState;
type SetState = (
    partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>),
) => void;

let inFlight: Promise<void> | null = null;

async function runLoad(get: GetState, set: SetState): Promise<void> {
    const canvases = await fetchBackendJson<CanvasApiResponse[]>('/canvases');
    persistedCanvasIds.clear();
    lastPersistedSnapshots.clear();
    canvases.forEach((canvas) => persistedCanvasIds.add(canvas.canvas_id));
    canvases.forEach((canvas) => {
        lastPersistedSnapshots.set(
            canvas.canvas_id,
            JSON.stringify({ name: canvas.canvas_json.name, canvas_json: canvas.canvas_json }),
        );
    });

    const nextCanvases = canvases.map((canvas) =>
        normalizeCanvasDocument(canvas.canvas_json, canvas.name),
    );

    const currentCanvases = get().canvases;
    const sameList =
        currentCanvases.length === nextCanvases.length &&
        currentCanvases.every((c, i) => c.canvasId === nextCanvases[i].canvasId);
    const sameSnapshots =
        sameList &&
        currentCanvases.every((canvas, index) =>
            JSON.stringify(canvas) === JSON.stringify(nextCanvases[index]),
        );

    if (!sameSnapshots) {
        const activeCanvasId = get().activeCanvasId;
        const nextActiveCanvasId =
            activeCanvasId && nextCanvases.some((canvas) => canvas.canvasId === activeCanvasId)
                ? activeCanvasId
                : nextCanvases[0]?.canvasId ?? null;
        set({
            canvases: nextCanvases,
            activeCanvasId: nextActiveCanvasId,
            ...(sameList ? {} : {
                selectedTrackId: null,
                selectedCurveInstanceId: null,
                selectedCurveInstanceIds: [],
                inspectorItem: null,
                isPropertiesPanelOpen: false,
            }),
        });
    }

    if (nextCanvases.length === 0) {
        const { activeWellId, activeWellName } = get();
        if (activeWellId && activeWellName) {
            await get().openWellCanvasForWell(activeWellId, activeWellName);
        }
    }
}

export async function loadCanvasesFromDB(
    get: GetState,
    set: SetState,
): Promise<void> {
    if (inFlight) {
        await inFlight;
        return;
    }
    inFlight = runLoad(get, set).finally(() => {
        inFlight = null;
    });
    await inFlight;
}
