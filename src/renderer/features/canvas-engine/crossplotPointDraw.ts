import * as PIXI from 'pixi.js';
import type { CrossplotConfig, CrossplotData, CrossplotPoint } from '../crossplot/types';
import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';
import { renderWellSprites } from './crossplotWellRenderer';

export function drawPoints(
    pointsContainer: PIXI.Container,
    points: CrossplotPoint[],
    config: CrossplotConfig,
    data: CrossplotData,
    viewport: ViewportRange,
    plotBounds: PlotBounds,
    pointTexture: PIXI.Texture,
    wellContainers: Map<string, PIXI.ParticleContainer>,
    spritePool: Map<string, PIXI.Sprite[]>,
    selectedDepths: Set<string>,
    selectionHexColor: number,
    selectionColorStr: string,
    depthRange: { min: number; max: number } | null,
): { pointPositions: { x: number; y: number }[] } {
    const wellColorMap = new Map(config.datasets.map((ds) => [ds.wellId, ds.color]));
    const visibleWellIds = new Set(config.datasets.filter((d) => d.visible).map((d) => d.wellId));
    const groupColorMap = buildGroupColorMap(config);
    const pointsByWell = groupPointsByWell(points);
    wellContainers.forEach((c, id) => { if (!pointsByWell.has(id)) c.visible = false; });
    const pointPositions = new Array(points.length);
    const pointToIndex = new Map<CrossplotPoint, number>();
    points.forEach((p, i) => pointToIndex.set(p, i));
    pointsByWell.forEach((wellPoints, wellId) => {
        renderWellSprites(wellId, wellPoints, visibleWellIds.has(wellId), pointsContainer, wellContainers, spritePool, pointTexture, viewport, config, plotBounds, pointToIndex, pointPositions, wellColorMap, groupColorMap, selectedDepths, selectionHexColor, selectionColorStr, depthRange, data);
    });
    return { pointPositions };
}

function buildGroupColorMap(config: CrossplotConfig): Map<string, string> {
    const map = new Map<string, string>();
    (config.groups || []).forEach((g) => { if (g.visible) g.depths.forEach((id) => map.set(id, g.color)); });
    return map;
}

function groupPointsByWell(points: CrossplotPoint[]): Map<string, CrossplotPoint[]> {
    const map = new Map<string, CrossplotPoint[]>();
    points.forEach((p) => { if (!map.has(p.well_id)) map.set(p.well_id, []); map.get(p.well_id)!.push(p); });
    return map;
}
