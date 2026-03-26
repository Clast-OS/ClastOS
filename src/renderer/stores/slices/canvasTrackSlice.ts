import type { StateCreator } from 'zustand';
import type { Track } from '../../features/canvas-engine/models';
import type { CanvasState } from './canvasStore.types';
import {
    DEFAULT_TRACK_WIDTH,
    scheduleCanvasSave,
    updateCanvasDocument,
    withUpdatedTimestamp,
} from './canvasHelpers';

export type TrackSlice = Pick<
    CanvasState,
    | 'addTrack'
    | 'removeTrack'
    | 'reorderTrack'
    | 'addCurveToTrack'
    | 'removeCurveFromTrack'
    | 'reorderCurveOnTrack'
    | 'applyCurveFill'
    | 'updateCurveProperties'
    | 'updateTrackProperties'
    | 'updatePanelViewport'
    | 'updatePrimaryViewport'
>;

export const createTrackSlice: StateCreator<CanvasState, [], [], TrackSlice> = (set, get) => ({
    addTrack: (canvasId, panelId, insertIndex, type = 'curve') => {
        const track: Track = {
            trackId: crypto.randomUUID(),
            width: type === 'depth' ? 60 : DEFAULT_TRACK_WIDTH,
            curves: [],
            grid: { vertical: 'major', horizontal: true },
            headerTemplate: 'classic',
            trackType: type,
        };
        let didInsert = false;
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => {
                    if (panel.panelId !== panelId) {
                        return panel;
                    }
                    didInsert = true;
                    const clampedIndex = insertIndex === undefined
                        ? panel.tracks.length
                        : Math.max(0, Math.min(insertIndex, panel.tracks.length));
                    return {
                        ...panel,
                        tracks: [
                            ...panel.tracks.slice(0, clampedIndex),
                            track,
                            ...panel.tracks.slice(clampedIndex),
                        ],
                    };
                }),
            })),
            selectedTrackId: didInsert ? track.trackId : state.selectedTrackId,
            isPropertiesPanelOpen: didInsert ? true : state.isPropertiesPanelOpen,
        }));

        if (!didInsert) {
            return null;
        }
        scheduleCanvasSave(canvasId, get);
        return track.trackId;
    },

    removeTrack: (canvasId, panelId, trackId) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, tracks: panel.tracks.filter((track) => track.trackId !== trackId) }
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
        if (sourceIndex === targetIndex) {
            return;
        }

        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => {
                    if (panel.panelId !== panelId) {
                        return panel;
                    }
                    const nextTracks = [...panel.tracks];
                    if (
                        sourceIndex < 0
                        || sourceIndex >= nextTracks.length
                        || targetIndex < 0
                        || targetIndex >= nextTracks.length
                    ) {
                        return panel;
                    }
                    const [moved] = nextTracks.splice(sourceIndex, 1);
                    nextTracks.splice(targetIndex, 0, moved);
                    return { ...panel, tracks: nextTracks };
                }),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    addCurveToTrack: (canvasId, panelId, trackId, curve) => {
        const curveWithInstance = {
            ...curve,
            instanceId: crypto.randomUUID(),
        };

        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => track.trackId === trackId
                            ? { ...track, curves: [...track.curves, curveWithInstance] }
                            : track),
                    }
                    : panel),
            })),
            selectedTrackId: trackId,
            selectedCurveInstanceId: curveWithInstance.instanceId,
            selectedCurveInstanceIds: [curveWithInstance.instanceId],
            isPropertiesPanelOpen: true,
        }));
        scheduleCanvasSave(canvasId, get);
    },

    removeCurveFromTrack: (canvasId, panelId, trackId, instanceId) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => track.trackId === trackId
                            ? { ...track, curves: track.curves.filter((curve) => curve.instanceId !== instanceId) }
                            : track),
                    }
                    : panel),
            })),
            selectedCurveInstanceId: state.selectedCurveInstanceId === instanceId ? null : state.selectedCurveInstanceId,
            selectedCurveInstanceIds: state.selectedCurveInstanceIds.filter((id) => id !== instanceId),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    reorderCurveOnTrack: (canvasId: string, panelId: string, trackId: string, instanceId: string, direction: number) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => {
                            if (track.trackId !== trackId) return track;
                            const nextCurves = [...track.curves];
                            const sourceIndex = nextCurves.findIndex((c) => c.instanceId === instanceId);
                            if (sourceIndex === -1) return track;
                            const targetIndex = sourceIndex + direction;
                            if (targetIndex < 0 || targetIndex >= nextCurves.length) return track;
                            const [moved] = nextCurves.splice(sourceIndex, 1);
                            nextCurves.splice(targetIndex, 0, moved);
                            return { ...track, curves: nextCurves };
                        }),
                    }
                    : panel),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    applyCurveFill: (context, fillType) => {
        const { activeCanvasId } = get();
        if (!activeCanvasId) return;
        get().updateCurveProperties(activeCanvasId, context.panelId, context.track.trackId, context.curve.instanceId, {
            fill: fillType === 'none' ? undefined : { mode: fillType as any },
        });
    },

    updateCurveProperties: (canvasId, panelId, trackId, instanceId, updates) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => track.trackId === trackId
                            ? {
                                ...track,
                                curves: track.curves.map((curve) => curve.instanceId === instanceId
                                    ? { ...curve, ...updates }
                                    : curve),
                            }
                            : track),
                    }
                    : panel),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    updateTrackProperties: (canvasId, panelId, trackId, updates) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? {
                        ...panel,
                        tracks: panel.tracks.map((track) => track.trackId === trackId
                            ? { ...track, ...updates }
                            : track),
                    }
                    : panel),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    updatePanelViewport: (canvasId, panelId, viewport) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                masterViewport: viewport,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, viewport }
                    : (panel.linkedToMaster ? { ...panel, viewport } : panel)),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    updatePrimaryViewport: (depthFrom, depthTo) => {
        const { activeCanvasId } = get();
        if (!activeCanvasId) return;
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, activeCanvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                masterViewport: { depthFrom, depthTo },
                panels: canvas.panels.map((panel) =>
                    panel.linkedToMaster ? { ...panel, viewport: { depthFrom, depthTo } } : panel,
                ),
            })),
        }));
        scheduleCanvasSave(activeCanvasId, get);
    },
});
