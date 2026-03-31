import { HEADER_HEIGHT } from './DepthTrack';
import type { CanvasDocument } from './models';
import type { ViewportState } from './types';

export function computePrimaryViewport(
    canvasDocument: CanvasDocument | null,
    screenHeight: number,
): { panelId: string; viewport: ViewportState } | null {
    if (!canvasDocument || canvasDocument.panels.length === 0) return null;
    const primaryPanel = canvasDocument.panels[0];
    const depthSpan = Math.max(primaryPanel.viewport.depthTo - primaryPanel.viewport.depthFrom, 1);
    const pixelsPerUnit = Math.max((screenHeight - HEADER_HEIGHT) / depthSpan, Number.MIN_VALUE);
    return {
        panelId: primaryPanel.panelId,
        viewport: { depthFrom: primaryPanel.viewport.depthFrom, depthTo: primaryPanel.viewport.depthTo, pixelsPerUnit },
    };
}

export function computePanelViewport(
    panel: { viewport: { depthFrom: number; depthTo: number } },
    screenHeight: number,
): ViewportState {
    const depthSpan = Math.max(panel.viewport.depthTo - panel.viewport.depthFrom, 1);
    return {
        depthFrom: panel.viewport.depthFrom,
        depthTo: panel.viewport.depthTo,
        pixelsPerUnit: Math.max((screenHeight - HEADER_HEIGHT) / depthSpan, Number.MIN_VALUE),
    };
}
