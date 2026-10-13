import type { CrossplotConfig, CrossplotData, CrossplotPoint, MineralLine } from '../crossplot/types';
import type { ViewportRange } from './crossplotEngineTypes';
import { evaluateLocalFilters } from './crossplotUtils';
import { drawAxes } from './crossplotAxisDraw';
import { drawPoints } from './crossplotPointDraw';
import { drawHistograms } from './crossplotHistogramDraw';
import { drawMineralLines, drawTrendlines } from './crossplotOverlayDraw';
import { buildSpatialIndex, calculateDistribution } from './crossplotSpatialIndex';
import { createShapeTexture } from './crossplotSceneBuilder';
import { renderUserNodeEndpointOverlay } from './crossplotUserNodeEndpointOverlay';
import type { CrossplotEngine } from './CrossplotEngine';
import { buildPickettSaturationLines } from '../crossplot/pickettLines';

export function renderEngine(e: CrossplotEngine): void {
    if (!e.data || !e.config) return;
    if (!e.hasAutoFit && e.points.length > 0) { e.fitToData(e.points); e.applyConfigAxisOverrides(); e.hasAutoFit = true; }
    if (!e.viewport) { if (e.data) { e.viewportHelper.resetViewport(e.data); e.viewport = e.viewportHelper.viewport; } }
    if (!e.viewport) return;
    ensureEngineTexture(e);
    e.depthRange = e.points.length ? { min: Math.min(...e.points.map((p) => p.depth)), max: Math.max(...e.points.map((p) => p.depth)) } : null;
    drawAxes(e.gridGraphics, e.axisGraphics, e.plotBounds, e.viewport, e.config, e.data, e.app);
    evaluateLocalFilters(e.points, e.config, e.data?.filter_status);
    drawEnginePoints(e);
    const referenceLines = resolveReferenceLines(e.config, e.data, e.viewport);
    if (referenceLines.length > 0) drawMineralLines(e.mineralGraphics, referenceLines, e.viewport, e.plotBounds, e.config);
    else e.mineralGraphics.clear();
    drawHistograms(e.histXGraphics, e.histYGraphics, e.plotBounds, e.viewport, e.config, e.points);
    drawTrendlines(e.trendlineGraphics, e.config.trendlines || [], e.viewport, e.plotBounds, e.config);
    renderUserNodeEndpointOverlay(e);
    const idx = buildSpatialIndex(e.points, e.viewport, e.config, e.plotBounds);
    e.gridBuckets = idx.gridBuckets; e.pointPositions = idx.pointPositions;
    calculateDistribution(e.points, e.viewport, e.config, e.options.onDistributionChange);
    e.renderSelection();
}

export function drawEnginePoints(e: CrossplotEngine): void {
    if (!e.data || !e.config || !e.viewport) return;
    e.pointPositions = drawPoints(e.pointsContainer, e.points, e.config, e.data, e.viewport, e.plotBounds, e.pointTexture, e.wellContainers, e.spritePool, e.selectedDepths, e.selectionHexColor, e.selectionColorStr, e.depthRange).pointPositions;
}

// Pure assembly of the reference lines painted on the mineral layer:
// backend mineralogy lines (only when toggled on) plus the Pickett water
// saturation lines, which exist solely for overlay-enabled Pickett charts.
// A plain crossplot therefore always resolves to backend lines or nothing.
export function resolveReferenceLines(
    config: CrossplotConfig,
    data: CrossplotData,
    viewport: ViewportRange,
): MineralLine[] {
    return [
        ...(config.showMineralLines ? data.mineral_lines || [] : []),
        ...buildPickettSaturationLines(config.pickettOverlay, {
            xMin: viewport.xMin,
            xMax: viewport.xMax,
            yMin: viewport.yMin,
            yMax: viewport.yMax,
            dataYMin: data.y_range.min,
            dataYMax: data.y_range.max,
            yUnit: data.wells[0]?.y_curve.unit,
        }),
    ];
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
