import type { StateCreator } from 'zustand';
import type { Track, TrackType } from '../../features/canvas-engine/models';
import type { CanvasState } from './canvasStore.types';
import { DEFAULT_TRACK_WIDTH, scheduleCanvasSave, updateCanvasDocument, withUpdatedTimestamp } from './canvasHelpers';

export type TrackMutationSlice = Pick<CanvasState, 'addTrack' | 'removeTrack' | 'reorderTrack'>;

const makeTrack = (type: TrackType): Track => ({
    trackId: crypto.randomUUID(),
    width: type === 'depth' ? 60 : DEFAULT_TRACK_WIDTH,
    curves: [],
    grid: { vertical: 'major', horizontal: true },
    headerTemplate: 'classic',
    trackType: type,
});

const clampIdx = (len: number, idx?: number) =>
    idx === undefined ? len : Math.max(0, Math.min(idx, len));

export const createTrackMutationSlice: StateCreator<CanvasState, [], [], TrackMutationSlice> = (set, get) => ({
    addTrack: (canvasId, panelId, insertIndex, type = 'curve') => {
        const track = makeTrack(type);
        let didInsert = false;
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => {
                    if (panel.panelId !== panelId) return panel;
                    didInsert = true;
                    const idx = clampIdx(panel.tracks.length, insertIndex);
                    return { ...panel, tracks: [...panel.tracks.slice(0, idx), track, ...panel.tracks.slice(idx)] };
                }),
            })),
            selectedTrackId: didInsert ? track.trackId : state.selectedTrackId,
            isPropertiesPanelOpen: didInsert ? true : state.isPropertiesPanelOpen,
        }));
        if (!didInsert) return null;
        scheduleCanvasSave(canvasId, get);
        return track.trackId;
    },

    removeTrack: (canvasId, panelId, trackId) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, tracks: panel.tracks.filter((t) => t.trackId !== trackId) }
                    : panel),
            })),
            selectedTrackId: state.selectedTrackId === trackId ? null : state.selectedTrackId,
            selectedCurveInstanceId: null,
            selectedCurveInstanceIds: [],
            isPropertiesPanelOpen: false,
        }));
        scheduleCanvasSave(canvasId, get);
    },

    reorderTrack: (canvasId, panelId, sourceIndex, targetIndex) => {
        if (sourceIndex === targetIndex) return;
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => {
                    if (panel.panelId !== panelId) return panel;
                    const next = [...panel.tracks];
                    if (sourceIndex < 0 || sourceIndex >= next.length || targetIndex < 0 || targetIndex >= next.length) return panel;
                    const [moved] = next.splice(sourceIndex, 1);
                    next.splice(targetIndex, 0, moved);
                    return { ...panel, tracks: next };
                }),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },
});
