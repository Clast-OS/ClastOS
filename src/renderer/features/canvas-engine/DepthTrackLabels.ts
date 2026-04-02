import * as PIXI from 'pixi.js';
import { DEPTH_TRACK_WIDTH, HEADER_HEIGHT, MINIMAP_WIDTH } from './DepthTrackConstants';

export function renderDepthLabels(
    graphics: PIXI.Graphics,
    viewport: { depthFrom: number; depthTo: number; pixelsPerUnit: number },
    canvasHeight: number,
    getLabel: () => PIXI.Text,
    hideUnusedLabels: () => void,
) {
    let interval = 1000;
    if (viewport.pixelsPerUnit > 10) interval = 1;
    else if (viewport.pixelsPerUnit > 1) interval = 10;
    else if (viewport.pixelsPerUnit > 0.1) interval = 100;
    let depth = Math.ceil(viewport.depthFrom / interval) * interval;
    while (depth <= viewport.depthTo) {
        const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
        if (y > HEADER_HEIGHT && y < canvasHeight) {
            graphics.lineStyle(1, 0x233042, 1);
            graphics.moveTo(40, y);
            graphics.lineTo(DEPTH_TRACK_WIDTH - MINIMAP_WIDTH - 6, y);
            const label = getLabel();
            label.text = depth.toFixed(0);
            const labelAreaWidth = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
            label.x = Math.max(0, (labelAreaWidth - label.width) / 2);
            label.y = y - 6;
        }
        depth += interval;
    }
    hideUnusedLabels();
}
