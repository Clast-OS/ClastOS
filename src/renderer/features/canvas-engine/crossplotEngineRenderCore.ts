import type { CrossplotPoint } from '../crossplot/types';
import type { ViewportRange } from './crossplotEngineTypes';
import { evaluateLocalFilters } from './crossplotUtils';
import { drawAxes } from './crossplotAxisDraw';
import { drawPoints } from './crossplotPointDraw';
import { drawHistograms } from './crossplotHistogramDraw';
import { drawMineralLines, drawTrendlines } from './crossplotOverlayDraw';
import { buildSpatialIndex, calculateDistribution } from './crossplotSpatialIndex';
import { createShapeTexture } from './crossplotSceneBuilder';
import type { CrossplotEngine } from './CrossplotEngine';

export function renderEngine(e: CrossplotEngine): void {
    if (!e.data || !e.config) return;
    if (!e.hasAutoFit && e.points.length > 0) { e.fitToData(e.points); e.applyConfigAxisOverrides(); e.hasAutoFit = true; }
    if (!e.viewport) { if (e.data) { e.viewportHelper.resetViewport(e.data); e.viewport = e.viewportHelper.viewport; } }
    if (!e.viewport) return;
    ensureEngineTexture(e);
    e.depthRange = e.points.length ? { min: Math.min(...e.points.map((p) => p.depth)), max: Math.max(...e.points.map((p) => p.depth)) } : null;
    drawAxes(e.gridGraphics, e.axisGraphics, e.plotBounds, e.viewport, e.config, e.data, e.app);
    evaluateLocalFilters(e.points, e.config);
    drawEnginePoints(e);
    if (e.config.showMineralLines) drawMineralLines(e.mineralGraphics, e.data!.mineral_lines || [], e.viewport, e.plotBounds, e.config);
    else e.mineralGraphics.clear();
    drawHistograms(e.histXGraphics, e.histYGraphics, e.plotBounds, e.viewport, e.config, e.points);
    drawTrendlines(e.trendlineGraphics, e.config.trendlines || [], e.viewport, e.plotBounds, e.config);
    const idx = buildSpatialIndex(e.points, e.viewport, e.config, e.plotBounds);
    e.gridBuckets = idx.gridBuckets; e.pointPositions = idx.pointPositions;
    calculateDistribution(e.points, e.viewport, e.config, e.options.onDistributionChange);
    e.renderSelection();
}

export function drawEnginePoints(e: CrossplotEngine): void {
    if (!e.data || !e.config || !e.viewport) return;
    e.pointPositions = drawPoints(e.pointsContainer, e.points, e.config, e.data, e.viewport, e.plotBounds, e.pointTexture, e.wellContainers, e.spritePool, e.selectedDepths, e.selectionHexColor, e.selectionColorStr, e.depthRange).pointPositions;
}

export function ensureEngineTexture(e: CrossplotEngine): void {
    if (!e.config) return;
    const size = Math.max(2, Math.min(10, e.config.pointSize)), shape = e.config.pointShape || 'Circle';
    const bw = e.config.pointBorderWidth ?? 0, bc = e.config.pointBorderColor ?? '#000000';
    if (size !== e.currentPointSize || shape !== e.currentPointShape || bw !== e.currentPointBorderWidth || bc !== e.currentPointBorderColor) {
        e.currentPointSize = size; e.currentPointShape = shape; e.currentPointBorderWidth = bw; e.currentPointBorderColor = bc;
        e.pointTexture = createShapeTexture(e.app, shape, size, bw, bc);
        e.spritePool.clear(); e.wellContainers.forEach((c) => c.removeChildren());
    }
}

export function computeHistograms(points: CrossplotPoint[], viewport: ViewportRange | null, bins = 50): { x: number[]; y: number[] } {
    if (!viewport || !points.length) return { x: [], y: [] };
    const xBins = new Array(bins).fill(0), yBins = new Array(bins).fill(0);
    const { xMin, xMax, yMin, yMax } = viewport;
    points.forEach((p) => {
        if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) {
            const xi = Math.floor(((p.x - xMin) / (xMax - xMin)) * bins);
            const yi = Math.floor(((p.y - yMin) / (yMax - yMin)) * bins);
            if (xi >= 0 && xi < bins) xBins[xi]++;
            if (yi >= 0 && yi < bins) yBins[yi]++;
        }
    });
    return { x: xBins, y: yBins };
}
