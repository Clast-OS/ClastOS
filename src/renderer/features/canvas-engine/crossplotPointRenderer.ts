import * as PIXI from 'pixi.js';
import type { CrossplotConfig, CrossplotPoint, CrossplotData } from '../crossplot/types';
import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';
import { xToPixel, yToPixel } from './crossplotCoords';
import { getFilterColor, resolvePointAppearance } from './crossplotUtils';

export function drawPoints(
    pointsContainer: PIXI.Container,
    spritePool: Map<string, PIXI.Sprite[]>,
    wellContainers: Map<string, PIXI.ParticleContainer>,
    points: CrossplotPoint[],
    pointPositions: { x: number; y: number }[],
    viewport: ViewportRange,
    config: CrossplotConfig,
    data: CrossplotData,
    pointTexture: PIXI.Texture,
    selectedDepths: Set<string>,
    selectionColorStr: string,
    selectionHexColor: number,
    depthRange: { min: number; max: number } | null,
): void {
    const filterColorMap = new Map<string, string>();
    config.filters.forEach(filter => {
        if (filter.color) filterColorMap.set(filter.filterId, filter.color);
    });
    const wellColorMap = new Map(config.datasets.map(ds => [ds.wellId, ds.color]));
    const visibleWellIds = new Set(config.datasets.filter(item => item.visible).map(item => item.wellId));

    const groupColorMap = new Map<string, string>();
    (config.groups || []).forEach(group => {
        if (!group.visible) return;
        group.depths.forEach(id => groupColorMap.set(id, group.color));
    });

    const pointsByWell = new Map<string, CrossplotPoint[]>();
    points.forEach(point => {
        if (!pointsByWell.has(point.well_id)) pointsByWell.set(point.well_id, []);
        pointsByWell.get(point.well_id)!.push(point);
    });

    wellContainers.forEach((container, wellId) => {
        if (!pointsByWell.has(wellId)) container.visible = false;
    });

    pointPositions.length = points.length;
    const pointToIndex = new Map<CrossplotPoint, number>();
    points.forEach((p, i) => pointToIndex.set(p, i));

    const cRange = data.c_range ? { min: data.c_range.min ?? 0, max: data.c_range.max ?? 1 } : null;

    pointsByWell.forEach((wellPoints, wellId) => {
        let container = wellContainers.get(wellId);
        if (!container) {
            container = new PIXI.ParticleContainer(2_000_000, { position: true, tint: true, alpha: true, scale: false });
            wellContainers.set(wellId, container);
            pointsContainer.addChild(container);
        }
        container.visible = visibleWellIds.has(wellId);
        const sprites = spritePool.get(wellId) || [];

        wellPoints.forEach((point, index) => {
            if (index >= sprites.length) {
                const sprite = new PIXI.Sprite(pointTexture);
                sprite.anchor.set(0.5);
                container!.addChild(sprite);
                sprites.push(sprite);
                spritePool.set(wellId, sprites);
            }
            const sprite = sprites[index];
            sprite.texture = pointTexture;
            const px = xToPixel(point.x, viewport, config, { x: 0, y: 0, width: 0, height: 0 });
            const py = yToPixel(point.y, viewport, config, { x: 0, y: 0, width: 0, height: 0 });
            sprite.x = px; sprite.y = py;
            const globalIndex = pointToIndex.get(point);
            if (globalIndex !== undefined) pointPositions[globalIndex] = { x: px, y: py };

            const pointId = `${point.well_id}|${point.depth}`;
            const wellColor = wellColorMap.get(wellId) || '#94A3B8';
            const filterColor = getFilterColor(point, filterColorMap);
            const baseGroupColor = groupColorMap.get(pointId);
            let finalGroupColor = baseGroupColor || null;
            if (selectedDepths.has(pointId)) {
                finalGroupColor = selectionColorStr;
            } else if (baseGroupColor) {
                const baseTint = parseInt(baseGroupColor.replace('#', '0x'), 16);
                if (baseTint === selectionHexColor) finalGroupColor = null;
            }
            const { tint, alpha } = resolvePointAppearance(point, wellColor, filterColor, finalGroupColor, config, depthRange, cRange);
            sprite.tint = tint; sprite.alpha = alpha; sprite.visible = true;
        });

        for (let i = wellPoints.length; i < sprites.length; i++) sprites[i].visible = false;
    });
}

export function drawPointsWithBounds(
    pointsContainer: PIXI.Container,
    spritePool: Map<string, PIXI.Sprite[]>,
    wellContainers: Map<string, PIXI.ParticleContainer>,
    points: CrossplotPoint[],
    pointPositions: { x: number; y: number }[],
    viewport: ViewportRange,
    config: CrossplotConfig,
    data: CrossplotData,
    plotBounds: PlotBounds,
    pointTexture: PIXI.Texture,
    selectedDepths: Set<string>,
    selectionColorStr: string,
    selectionHexColor: number,
    depthRange: { min: number; max: number } | null,
): void {
    const filterColorMap = new Map<string, string>();
    config.filters.forEach(filter => {
        if (filter.color) filterColorMap.set(filter.filterId, filter.color);
    });
    const wellColorMap = new Map(config.datasets.map(ds => [ds.wellId, ds.color]));
    const visibleWellIds = new Set(config.datasets.filter(item => item.visible).map(item => item.wellId));

    const groupColorMap = new Map<string, string>();
    (config.groups || []).forEach(group => {
        if (!group.visible) return;
        group.depths.forEach(id => groupColorMap.set(id, group.color));
    });

    const pointsByWell = new Map<string, CrossplotPoint[]>();
    points.forEach(point => {
        if (!pointsByWell.has(point.well_id)) pointsByWell.set(point.well_id, []);
        pointsByWell.get(point.well_id)!.push(point);
    });

    wellContainers.forEach((container, wellId) => {
        if (!pointsByWell.has(wellId)) container.visible = false;
    });

    pointPositions.length = points.length;
    const pointToIndex = new Map<CrossplotPoint, number>();
    points.forEach((p, i) => pointToIndex.set(p, i));

    const cRange = data.c_range ? { min: data.c_range.min ?? 0, max: data.c_range.max ?? 1 } : null;

    pointsByWell.forEach((wellPoints, wellId) => {
        let container = wellContainers.get(wellId);
        if (!container) {
            container = new PIXI.ParticleContainer(2_000_000, { position: true, tint: true, alpha: true, scale: false });
            wellContainers.set(wellId, container);
            pointsContainer.addChild(container);
        }
        container.visible = visibleWellIds.has(wellId);
        const sprites = spritePool.get(wellId) || [];

        wellPoints.forEach((point, index) => {
            if (index >= sprites.length) {
                const sprite = new PIXI.Sprite(pointTexture);
                sprite.anchor.set(0.5);
                container!.addChild(sprite);
                sprites.push(sprite);
                spritePool.set(wellId, sprites);
            }
            const sprite = sprites[index];
            sprite.texture = pointTexture;
            const px = xToPixel(point.x, viewport, config, plotBounds);
            const py = yToPixel(point.y, viewport, config, plotBounds);
            sprite.x = px; sprite.y = py;
            const globalIndex = pointToIndex.get(point);
            if (globalIndex !== undefined) pointPositions[globalIndex] = { x: px, y: py };

            const pointId = `${point.well_id}|${point.depth}`;
            const wellColor = wellColorMap.get(wellId) || '#94A3B8';
            const filterColor = getFilterColor(point, filterColorMap);
            const baseGroupColor = groupColorMap.get(pointId);
            let finalGroupColor = baseGroupColor || null;
            if (selectedDepths.has(pointId)) {
                finalGroupColor = selectionColorStr;
            } else if (baseGroupColor) {
                const baseTint = parseInt(baseGroupColor.replace('#', '0x'), 16);
                if (baseTint === selectionHexColor) finalGroupColor = null;
            }
            const { tint, alpha } = resolvePointAppearance(point, wellColor, filterColor, finalGroupColor, config, depthRange, cRange);
            sprite.tint = tint; sprite.alpha = alpha; sprite.visible = true;
        });

        for (let i = wellPoints.length; i < sprites.length; i++) sprites[i].visible = false;
    });
}
