import { fetchBackendJson } from '../../lib/backendClient';
import type { CanvasState } from './canvasStore.types';
import {
    persistCanvasDocument,
    updateCanvasDocument,
} from './canvasHelpers';
import {
    buildAutoLayoutCanvas,
    type AutoLayoutResponse,
    type WellDepthRangeResponse,
} from './canvasTemplateSlice';

type GetState = () => CanvasState;
type SetState = (partial: Partial<CanvasState> | ((state: CanvasState) => Partial<CanvasState>)) => void;

export async function saveCanvasesToDB(get: GetState): Promise<void> {
    await Promise.all(
        get().canvases.map((canvas) => persistCanvasDocument(canvas.canvasId, get)),
    );
}

export async function openWellCanvasForWell(
    wellId: string,
    wellName: string,
    get: GetState,
    set: SetState,
): Promise<string> {
    const existingCanvas = get().canvases.find((canvas) =>
        canvas.panels.some((panel) =>
            panel.tracks.some((track) =>
                track.curves.some((curve) => curve.wellId === wellId),
            ),
        ),
    );

    set({ activeWellId: wellId, activeWellName: wellName });

    if (existingCanvas) {
        set({ activeCanvasId: existingCanvas.canvasId });
        return existingCanvas.canvasId;
    }

    const [autoLayout, depthRange] = await Promise.all([
        fetchBackendJson<AutoLayoutResponse>(`/wells/${wellId}/auto-layout`),
        fetchBackendJson<WellDepthRangeResponse>(`/wells/${wellId}/depth-range`),
    ]);
    const blankCanvas = get().canvases.find((canvas) =>
        canvas.panels.every((panel) => panel.tracks.every((track) => track.curves.length === 0)),
    );
    const canvas = buildAutoLayoutCanvas(wellId, wellName, autoLayout, depthRange, blankCanvas);

    set((state) => ({
        canvases: blankCanvas
            ? updateCanvasDocument(state.canvases, blankCanvas.canvasId, () => canvas)
            : [...state.canvases, canvas],
        activeCanvasId: canvas.canvasId,
        selectedTrackId: null,
        selectedCurveInstanceId: null,
        isPropertiesPanelOpen: false,
    }));

    await persistCanvasDocument(canvas.canvasId, get);
    return canvas.canvasId;
}
