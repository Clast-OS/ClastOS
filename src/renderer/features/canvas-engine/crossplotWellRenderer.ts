import * as PIXI from 'pixi.js';
import type { CrossplotPoint } from '../crossplot/types';
import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';
import { resolvePointAppearance, getFilterColor } from './crossplotUtils';
import { colorToHexNumber } from './crossplotColorUtils';
import { xToPixel, yToPixel } from './crossplotCoordTransform';

export function renderWellSprites(
    wellId: string, wellPoints: CrossplotPoint[], visible: boolean,
    parent: PIXI.Container, wellContainers: Map<string, PIXI.ParticleContainer>,
    spritePool: Map<string, PIXI.Sprite[]>, pointTexture: PIXI.Texture,
    viewport: ViewportRange, config: CrossplotConfig, plotBounds: PlotBounds,
    pointToIndex: Map<CrossplotPoint, number>, pointPositions: { x: number; y: number }[],
    wellColorMap: Map<string, string>, groupColorMap: Map<string, string>,
    selectedDepths: Set<string>, selectionHexColor: number, selectionColorStr: string,
    depthRange: { min: number; max: number } | null, data: CrossplotData,
): void {
    const container = getContainer(wellId, parent, wellContainers);
    container.visible = visible;
    const sprites = spritePool.get(wellId) || [];
    const filterColorMap = new Map<string, string>();
    config.filters.forEach((f) => { if (f.color) filterColorMap.set(f.filterId, f.color); });
    wellPoints.forEach((point, wellIndex) => {
        const idx = pointToIndex.get(point);
        if (idx === undefined) return;
        if (wellIndex >= sprites.length) {
            const sprite = new PIXI.Sprite(pointTexture);
            sprite.anchor.set(0.5); container.addChild(sprite); sprites.push(sprite); spritePool.set(wellId, sprites);
        }
        const sprite = sprites[wellIndex];
        sprite.texture = pointTexture;
        const px = xToPixel(point.x, viewport, config.xLog, config.xReversed ?? false, plotBounds);
        const py = yToPixel(point.y, viewport, config.yLog, config.yReversed ?? false, plotBounds);
        sprite.x = px; sprite.y = py;
        pointPositions[idx] = { x: px, y: py };
        const pointId = `${point.well_id}|${point.depth}`;
        const wellColor = wellColorMap.get(wellId) || 'var(--color-text-secondary)';
        const filterColor = getFilterColor(point, filterColorMap);
        let finalGroupColor = groupColorMap.get(pointId) || null;
        if (selectedDepths.has(pointId)) finalGroupColor = selectionColorStr;
        else if (groupColorMap.has(pointId) && colorToHexNumber(groupColorMap.get(pointId)!) === selectionHexColor) finalGroupColor = null;
        const { tint, alpha } = resolvePointAppearance(point, wellColor, filterColor, finalGroupColor, config, depthRange, data.c_range ? { min: data.c_range.min ?? 0, max: data.c_range.max ?? 1 } : null);
        sprite.tint = tint; sprite.alpha = alpha; sprite.visible = true;
    });
    for (let i = wellPoints.length; i < sprites.length; i++) sprites[i].visible = false;
}

function getContainer(wellId: string, parent: PIXI.Container, map: Map<string, PIXI.ParticleContainer>): PIXI.ParticleContainer {
    let c = map.get(wellId);
    if (!c) { c = new PIXI.ParticleContainer(2_000_000, { position: true, tint: true, alpha: true, scale: false }); map.set(wellId, c); parent.addChild(c); }
    return c;
}

import type { CrossplotConfig, CrossplotData } from '../crossplot/types';
