import type { CanvasDocument, Panel } from '../../features/canvas-engine/models';
import { DEFAULT_DEPTH_TRACK_WIDTH } from './canvasConstants';

export function createEmptyPanel(name = 'Panel 1'): Panel {
    return {
        panelId: crypto.randomUUID(),
        name,
        depthTrack: { width: DEFAULT_DEPTH_TRACK_WIDTH },
        tracks: [],
        viewport: { depthFrom: 0, depthTo: 1000 },
        linkedToMaster: true,
    };
}

export function createEmptyCanvasDocument(name: string): CanvasDocument {
    const timestamp = new Date().toISOString();
    return {
        canvasId: crypto.randomUUID(),
        name,
        panels: [createEmptyPanel()],
        masterViewport: { depthFrom: 0, depthTo: 1000 },
        createdAt: timestamp,
        updatedAt: timestamp,
    };
}

export function nextDefaultCanvasName(canvases: CanvasDocument[]): string {
    const existingIndexes = canvases
        .map((canvas) => {
            const match = canvas.name.match(/^Well Canvas (\d+)$/);
            return match ? Number.parseInt(match[1], 10) : 0;
        })
        .filter((value) => value > 0);
    const nextIndex = existingIndexes.length > 0 ? Math.max(...existingIndexes) + 1 : 1;
    return `Well Canvas ${nextIndex}`;
}
