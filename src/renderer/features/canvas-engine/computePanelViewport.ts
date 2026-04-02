import { HEADER_HEIGHT } from './DepthTrack';
import type { ViewportState } from './types';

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
