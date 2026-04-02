import { fetchBackendJson } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import {
    lastPersistedSnapshots,
    nextDefaultCanvasName,
    normalizeCanvasDocument,
    persistCanvasDocument,
    persistedCanvasIds,
} from './canvasHelpers';


interface CanvasApiResponse {
    canvas_id: string;
    name: string;
    canvas_json: import('../../features/canvas-engine/models').CanvasDocument;
}

type GetState = () => CanvasState;

export async function loadCanvasesFromDB(
    get: GetState,
    set: (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void,
): Promise<void> {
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
    set({
        canvases: nextCanvases,
        activeCanvasId: nextCanvases[0]?.canvasId ?? null,
        selectedTrackId: null,
        selectedCurveInstanceId: null,
        selectedCurveInstanceIds: [],
        inspectorItem: null,
        isPropertiesPanelOpen: false,
    });

    if (nextCanvases.length === 0) {
        const { activeWellId, activeWellName } = get();
        if (activeWellId && activeWellName) {
            await get().openWellCanvasForWell(activeWellId, activeWellName);
            return;
        }

        const defaultCanvasId = get().createCanvas(nextDefaultCanvasName([]));
        await persistCanvasDocument(defaultCanvasId, get);
    }
}
