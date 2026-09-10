import type { StateCreator } from 'zustand';
import type { CurveOnTrack, Track } from '../../features/canvas-engine/models';
import type { CanvasState } from './canvasStore.types';
import { markDirty, updateCanvasDocument, withUpdatedTimestamp } from './canvasHelpers';

export type CurveOnTrackSlice = Pick<CanvasState,
    'addCurveToTrack' | 'removeCurveFromTrack' | 'reorderCurveOnTrack' | 'applyCurveFill'
>;

export const createCurveOnTrackSlice: StateCreator<CanvasState, [], [], CurveOnTrackSlice> = (set, get) => ({
    addCurveToTrack: (canvasId, panelId, trackId, curve: Omit<CurveOnTrack, 'instanceId'>) => {
        const curveWithInstance: CurveOnTrack = { ...curve, instanceId: crypto.randomUUID() };
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, tracks: panel.tracks.map((track) => track.trackId === trackId
                        ? { ...track, curves: [...track.curves, curveWithInstance] }
                        : track) }
                    : panel),
            })),
            selectedTrackId: trackId,
            selectedCurveInstanceId: curveWithInstance.instanceId,
            selectedCurveInstanceIds: [curveWithInstance.instanceId],
            isPropertiesPanelOpen: true,
        }));
        markDirty(canvasId);
    },

    removeCurveFromTrack: (canvasId, panelId, trackId, instanceId) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, tracks: panel.tracks.map((track) => track.trackId === trackId
                        ? { ...track, curves: track.curves.filter((c) => c.instanceId !== instanceId) }
                        : track) }
                    : panel),
            })),
            selectedCurveInstanceId: state.selectedCurveInstanceId === instanceId ? null : state.selectedCurveInstanceId,
            selectedCurveInstanceIds: state.selectedCurveInstanceIds.filter((id) => id !== instanceId),
        }));
        markDirty(canvasId);
    },

    reorderCurveOnTrack: (canvasId, panelId, trackId, instanceId, direction) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, tracks: panel.tracks.map((track) => {
                        if (track.trackId !== trackId) return track;
                        const next = [...track.curves];
                        const src = next.findIndex((c) => c.instanceId === instanceId);
                        if (src === -1) return track;
                        const tgt = src + direction;
                        if (tgt < 0 || tgt >= next.length) return track;
                        const [moved] = next.splice(src, 1);
                        next.splice(tgt, 0, moved);
                        return { ...track, curves: next };
                    }) }
                    : panel),
            })),
        }));
        markDirty(canvasId);
    },

    applyCurveFill: (context: { panelId: string; track: Track; curve: CurveOnTrack }, fillType: string) => {
        const { activeCanvasId } = get();
        if (!activeCanvasId) return;
        const mode = (['left', 'right', 'reference', 'between'] as const).find((m) => m === fillType);
        get().updateCurveProperties(activeCanvasId, context.panelId, context.track.trackId, context.curve.instanceId, {
            fill: !mode ? undefined : { mode },
        });
    },
});
