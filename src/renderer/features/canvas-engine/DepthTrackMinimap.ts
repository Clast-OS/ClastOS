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
    wellName?: string,
) {
    const headerWidth = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH; // 72 px usable

    // Row 1 — Well name (truncated to 8 chars) or "MD" fallback
    const rawTitle = wellName && wellName.trim().length > 0 ? wellName.trim() : 'MD';
    titleText.text = rawTitle.length > 8 ? rawTitle.substring(0, 7) + '…' : rawTitle;
    titleText.x = Math.max(0, (headerWidth - titleText.width) / 2);
    titleText.y = 6;

    // Row 2 — unit stacked directly below title (was placed beside, causing overflow)
    unitText.text = unitSystem ? `(${unitSystem.toUpperCase()})` : '(--)';
    unitText.x = Math.max(0, (headerWidth - unitText.width) / 2);
    unitText.y = titleText.y + titleText.height + 1;

    // Row 3 — scale ratio
    const pixelsPerInch = 96;
    const pixelsPerCm = pixelsPerInch / 2.54;
    const pixelsPerReference = unitSystem === 'm' ? pixelsPerCm : pixelsPerInch;
    const unitsPerReference = unitSystem === 'm' ? 100 : unitSystem === 'ft' ? 12 : 1;
    const rawScale = (pixelsPerReference / Math.max(viewport.pixelsPerUnit, 0.001)) * unitsPerReference;
    const roundedScale = rawScale < 10 ? Math.round(rawScale) : Math.round(rawScale / 10) * 10;
    scaleText.text = `1:${Math.max(1, roundedScale)}`;
    scaleText.x = Math.max(0, (headerWidth - scaleText.width) / 2);
    scaleText.y = 38;

    // Row 4 — "DEPTH" label
    depthLabelText.x = Math.max(0, (headerWidth - depthLabelText.width) / 2);
    depthLabelText.y = 66;
}
