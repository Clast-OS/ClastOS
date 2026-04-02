import * as PIXI from 'pixi.js';
import { DEPTH_TRACK_WIDTH, HEADER_HEIGHT, MINIMAP_WIDTH } from './DepthTrackConstants';

export function renderMinimap(
    minimap: PIXI.Graphics,
    viewport: { depthFrom: number; depthTo: number },
    fullDepthFrom: number,
    fullDepthTo: number,
    canvasHeight: number,
) {
    const fullDepthSpan = Math.max(fullDepthTo - fullDepthFrom, 1);
    const viewTopRatio = (viewport.depthFrom - fullDepthFrom) / fullDepthSpan;
    const viewBottomRatio = (viewport.depthTo - fullDepthFrom) / fullDepthSpan;
    const minimapX = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
    const minimapY = HEADER_HEIGHT;
    const minimapHeight = canvasHeight - HEADER_HEIGHT;
    minimap.clear();
    minimap.beginFill(0x111827);
    minimap.drawRect(minimapX, minimapY, MINIMAP_WIDTH, minimapHeight);
    minimap.endFill();
    minimap.beginFill(0x3B82F6, 0.55);
    minimap.drawRect(minimapX, minimapY + minimapHeight * viewTopRatio, MINIMAP_WIDTH, Math.max(4, minimapHeight * (viewBottomRatio - viewTopRatio)));
    minimap.endFill();
}

export function updateHeaderLabels(
    titleText: PIXI.Text, unitText: PIXI.Text, scaleText: PIXI.Text, depthLabelText: PIXI.Text,
    viewport: { pixelsPerUnit: number }, unitSystem: 'ft' | 'm' | null,
) {
    titleText.text = 'REFERENCE';
    titleText.x = 8;
    titleText.y = 8;
    unitText.text = unitSystem ? `(${unitSystem.toUpperCase()})` : '(--)';
    unitText.x = titleText.x + titleText.width + 6;
    unitText.y = 10;
    const pixelsPerInch = 96;
    const pixelsPerCm = pixelsPerInch / 2.54;
    const pixelsPerReference = unitSystem === 'm' ? pixelsPerCm : pixelsPerInch;
    const unitsPerReference = unitSystem === 'm' ? 100 : unitSystem === 'ft' ? 12 : 1;
    const rawScale = (pixelsPerReference / Math.max(viewport.pixelsPerUnit, 0.001)) * unitsPerReference;
    const roundedScale = rawScale < 10 ? Math.round(rawScale) : Math.round(rawScale / 10) * 10;
    scaleText.text = `1:${Math.max(1, roundedScale)}`;
    scaleText.x = 8;
    scaleText.y = 38;
    const headerWidth = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
    depthLabelText.x = Math.max(0, (headerWidth - depthLabelText.width) / 2);
    depthLabelText.y = 66;
}
