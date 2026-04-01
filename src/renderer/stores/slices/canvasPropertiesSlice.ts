import type { StateCreator } from 'zustand';
import type { CurveOnTrack, PanelViewport, Track } from '../../features/canvas-engine/models';
import type { CanvasState } from './canvasStore.types';
import { scheduleCanvasSave, updateCanvasDocument, withUpdatedTimestamp } from './canvasHelpers';

export type PropertiesSlice = Pick<CanvasState,
    'updateCurveProperties' | 'updateTrackProperties' | 'updatePanelViewport' | 'updatePrimaryViewport'
>;

export const createPropertiesSlice: StateCreator<CanvasState, [], [], PropertiesSlice> = (set, get) => ({
    updateCurveProperties: (canvasId, panelId, trackId, instanceId, updates: Partial<CurveOnTrack>) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, tracks: panel.tracks.map((track) => track.trackId === trackId
                        ? { ...track, curves: track.curves.map((curve) => curve.instanceId === instanceId
                            ? { ...curve, ...updates } : curve) }
                        : track) }
                    : panel),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    updateTrackProperties: (canvasId, panelId, trackId, updates: Partial<Track>) => {
        set((state) => ({
            canvases: updateCanvasDocument(state.canvases, canvasId, (canvas) => withUpdatedTimestamp({
                ...canvas,
                panels: canvas.panels.map((panel) => panel.panelId === panelId
                    ? { ...panel, tracks: panel.tracks.map((track) => track.trackId === trackId
                        ? { ...track, ...updates } : track) }
                    : panel),
            })),
        }));
        scheduleCanvasSave(canvasId, get);
    },

    updatePanelViewport: (canvasId, panelId, viewport: PanelViewport) => {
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
                panels: canvas.panels.map((panel) => panel.linkedToMaster
                    ? { ...panel, viewport: { depthFrom, depthTo } } : panel),
            })),
        }));
        scheduleCanvasSave(activeCanvasId, get);
    },
});
