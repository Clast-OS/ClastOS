import type { TrackType } from '../../canvas-engine/models';
import type { CurveDropTarget } from '../../canvas-engine/CanvasEngine';
import { resolveInsertTarget } from './resolveInsertTarget';
import { ensureCanvas, resolveCanvas } from './contextMenuCanvasResolver';

interface ContextMenuState {
    dropTarget: CurveDropTarget | null;
}

interface UseContextMenuHandlersWellParams {
    activeCanvasId: string | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    primaryWellId: string | null;
    primaryWellName: string | null;
    canvasContextMenu: ContextMenuState | null;
    nextCanvasName: string;
    createCanvas: (name: string) => string;
    setActiveCanvas: (canvasId: string) => void;
    bindCanvasToView: (canvasId: string) => void;
    addTrack: (
        canvasId: string,
        panelId: string,
        insertIndex?: number,
        type?: TrackType,
    ) => string | null;
    updateTrackProperties: (
        canvasId: string,
        panelId: string,
        trackId: string,
        updates: Record<string, unknown>,
    ) => void;
    beginZoneCreation: (trackId: string) => void;
    setError: (msg: string | null) => void;
}

export function useContextMenuHandlersWell(
    params: UseContextMenuHandlersWellParams,
) {
    const {
        activeCanvasId,
        activeDepthRange,
        primaryWellId,
        primaryWellName,
        canvasContextMenu,
        nextCanvasName,
        createCanvas,
        setActiveCanvas,
        bindCanvasToView,
        addTrack,
        updateTrackProperties,
        beginZoneCreation,
        setError,
    } = params;

    const onAddTrack = () => {
        const canvasId = ensureCanvas(
            activeCanvasId,
            createCanvas,
            setActiveCanvas,
            bindCanvasToView,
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
            bindCanvasToView,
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

    const onCreateZones = () => {
        if (!primaryWellId || !activeDepthRange) {
            setError('Open a plotted well before creating zones.');
            return;
        }
        const canvasId = ensureCanvas(
            activeCanvasId,
            createCanvas,
            setActiveCanvas,
            bindCanvasToView,
            nextCanvasName,
        );
        if (!canvasId) return;
        const canvas = resolveCanvas(canvasId, setError);
        if (!canvas) return;
        const { targetPanelId, insertIndex } = resolveInsertTarget(
            canvas,
            canvasContextMenu?.dropTarget ?? null,
        );
        const trackId = addTrack(canvasId, targetPanelId, insertIndex, 'zones');
        if (!trackId) {
            setError('Could not create the zonation track.');
            return;
        }
        updateTrackProperties(canvasId, targetPanelId, trackId, {
            label: 'Zonation',
            zoneDatasetId: null,
            zoneDatasetName: 'Zonation',
            zoneWellId: primaryWellId,
            zoneWellName: primaryWellName,
            zoneEnvelopeTopMd: activeDepthRange.depthFrom,
            zoneEnvelopeBaseMd: activeDepthRange.depthTo,
        });
        beginZoneCreation(trackId);
    };

    return { onAddTrack, onAddDepthTrack, onCreateZones };
}
