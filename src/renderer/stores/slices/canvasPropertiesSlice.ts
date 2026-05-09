import type { StateCreator } from 'zustand';
import type { CurveOnTrack, PanelViewport, Track } from '../../features/canvas-engine/models';
import type { CanvasState } from './canvasStore.types';
import { markDirty, updateCanvasDocument, withUpdatedTimestamp } from './canvasHelpers';

export type PropertiesSlice = Pick<CanvasState,
    'updateCurveProperties' | 'retargetCurveProperties' | 'updateTrackProperties' | 'updatePanelViewport' | 'updatePrimaryViewport'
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
        markDirty(canvasId);
    },

    retargetCurveProperties: (canvasId, panelId, trackId, instanceId, updates) => {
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
        markDirty(canvasId, { silent: true });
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
        markDirty(canvasId);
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
        markDirty(canvasId);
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
        markDirty(activeCanvasId);
    },
});
