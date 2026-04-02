import type { TrackType } from '../../canvas-engine/models';
import type { CurveDropTarget } from '../../canvas-engine/CanvasEngine';
import { resolveInsertTarget } from './resolveInsertTarget';
import { ensureCanvas, resolveCanvas } from './contextMenuCanvasResolver';

interface ContextMenuState {
    dropTarget: CurveDropTarget | null;
}

interface UseContextMenuHandlersWellParams {
    activeCanvasId: string | null;
    canvasContextMenu: ContextMenuState | null;
    nextCanvasName: string;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    addTrack: (
        canvasId: string,
        panelId: string,
        insertIndex?: number,
        type?: TrackType,
    ) => string | null;
    saveCanvasesToDB: () => Promise<void>;
    setError: (msg: string | null) => void;
}

export function useContextMenuHandlersWell(
    params: UseContextMenuHandlersWellParams,
) {
    const {
        activeCanvasId,
        canvasContextMenu,
        nextCanvasName,
        createCanvas,
        setActiveCanvas,
        addTrack,
        saveCanvasesToDB,
        setError,
    } = params;

    const onAddTrack = () => {
        const canvasId = ensureCanvas(
            activeCanvasId,
            createCanvas,
            setActiveCanvas,
            nextCanvasName,
        );
        if (!canvasId) return;
        const canvas = resolveCanvas(canvasId, setError);
        if (!canvas) return;
        const { targetPanelId, insertIndex } = resolveInsertTarget(
            canvas,
            canvasContextMenu?.dropTarget ?? null,
        );
        addTrack(canvasId, targetPanelId, insertIndex);
    };

    const onAddDepthTrack = () => {
        const canvasId = ensureCanvas(
            activeCanvasId,
            createCanvas,
            setActiveCanvas,
            nextCanvasName,
        );
        if (!canvasId) return;
        const canvas = resolveCanvas(canvasId, setError);
        if (!canvas) return;
        const { targetPanelId, insertIndex } = resolveInsertTarget(
            canvas,
            canvasContextMenu?.dropTarget ?? null,
        );
        addTrack(canvasId, targetPanelId, insertIndex, 'depth');
    };

    const onSave = () => {
        if (activeCanvasId) void saveCanvasesToDB();
    };

    return { onAddTrack, onAddDepthTrack, onSave };
}
