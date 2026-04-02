import type { CanvasDocument } from '../../features/canvas-engine/models';
import { createEmptyPanel } from './canvasFactory';
import { DEFAULT_DEPTH_TRACK_WIDTH } from './canvasConstants';

export function updateCanvasDocument(
    canvases: CanvasDocument[],
    canvasId: string,
    updater: (canvas: CanvasDocument) => CanvasDocument,
): CanvasDocument[] {
    return canvases.map((canvas) => canvas.canvasId === canvasId ? updater(canvas) : canvas);
}

export function withUpdatedTimestamp(canvas: CanvasDocument): CanvasDocument {
    return { ...canvas, updatedAt: new Date().toISOString() };
}

export function normalizeCanvasDocument(canvas: CanvasDocument, fallbackName?: string): CanvasDocument {
    const masterViewport = {
        depthFrom: canvas.masterViewport?.depthFrom ?? 0,
        depthTo: canvas.masterViewport?.depthTo ?? 1000,
    };

    const panels = Array.isArray(canvas.panels) && canvas.panels.length > 0
        ? canvas.panels.map((panel, index) => ({
            panelId: panel.panelId ?? crypto.randomUUID(),
            name: panel.name ?? `Panel ${index + 1}`,
            depthTrack: { width: panel.depthTrack?.width ?? DEFAULT_DEPTH_TRACK_WIDTH },
            tracks: Array.isArray(panel.tracks)
                ? panel.tracks.map((track) => ({
                    ...track,
                    grid: track.grid ?? { vertical: 'major', horizontal: true },
                    headerTemplate: track.headerTemplate ?? 'classic',
                }))
                : [],
            viewport: panel.viewport ?? masterViewport,
            linkedToMaster: panel.linkedToMaster ?? true,
        }))
        : [createEmptyPanel()];

    return {
        ...canvas,
        name: canvas.name || fallbackName || 'Well Canvas',
        panels,
        masterViewport,
    };
}
