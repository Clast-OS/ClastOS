import * as PIXI from 'pixi.js';
import type { CrossplotConfig } from '../crossplot/types';
import type { PlotBounds, ViewportRange } from './crossplotEngineTypes';
import { hexToTint } from './crossplotColorUtils';

export function drawHistograms(
    histXGraphics: PIXI.Graphics,
    histYGraphics: PIXI.Graphics,
    plotBounds: PlotBounds,
    viewport: ViewportRange,
    config: CrossplotConfig,
    points: { x: number; y: number; well_id: string; passes_filters?: boolean }[],
): void {
    histXGraphics.clear(); histYGraphics.clear();
    if (!config || !points.length) return;
    const bins = 50;
    const { xMin, xMax, yMin, yMax } = viewport;
    const counts = binPoints(points, bins, xMin, xMax, yMin, yMax, config);
    const maxCountX = Math.max(...computeTotal(counts.x, bins), 1);
    const maxCountY = Math.max(...computeTotal(counts.y, bins), 1);
    const colorMap = new Map(config.datasets.map((d) => [d.wellId, d.color]));
    if (config.showXHist !== false) drawXHist(histXGraphics, counts.x, plotBounds, maxCountX, colorMap, config, bins);
    if (config.showYHist !== false) drawYHist(histYGraphics, counts.y, plotBounds, maxCountY, colorMap, config, bins);
}

function binPoints(
    points: { x: number; y: number; well_id: string; passes_filters?: boolean }[],
    bins: number, xMin: number, xMax: number, yMin: number, yMax: number,
    config: CrossplotConfig,
): { x: Map<string, number[]>, y: Map<string, number[]> } {
    const xC = new Map<string, number[]>(), yC = new Map<string, number[]>();
    const vis = new Set(config.datasets.filter((d) => d.visible !== false).map((d) => d.wellId));
    // Bin in the same space the axes render in: log10 for log axes
    // (mirrors xToPixel/yToPixel so bars line up with the scatter).
    const xMinT = axisValue(xMin, config.xLog), xMaxT = axisValue(xMax, config.xLog);
    const yMinT = axisValue(yMin, config.yLog), yMaxT = axisValue(yMax, config.yLog);
    const xSpan = (xMaxT - xMinT) || 1, ySpan = (yMaxT - yMinT) || 1;
    // NPHI (0.45 -> -0.15) and DT (140 -> 40) viewports are intentionally
    // inverted: normalize the range check, the signed-span bin math below
    // and the bar placement already track inversion correctly.
    const xLo = Math.min(xMin, xMax), xHi = Math.max(xMin, xMax);
    const yLo = Math.min(yMin, yMax), yHi = Math.max(yMin, yMax);
    points.forEach((p) => {
        if (!vis.has(p.well_id) || p.passes_filters === false) return;
        if (p.x >= xLo && p.x <= xHi && p.y >= yLo && p.y <= yHi) {
            const xi = Math.floor(((axisValue(p.x, config.xLog) - xMinT) / xSpan) * bins);
            const yi = Math.floor(((axisValue(p.y, config.yLog) - yMinT) / ySpan) * bins);
            if (xi >= 0 && xi < bins) { if (!xC.has(p.well_id)) xC.set(p.well_id, new Array(bins).fill(0)); xC.get(p.well_id)![xi]++; }
            if (yi >= 0 && yi < bins) { if (!yC.has(p.well_id)) yC.set(p.well_id, new Array(bins).fill(0)); yC.get(p.well_id)![yi]++; }
        }
    });
    return { x: xC, y: yC };
}

// Same transform as xToPixel/yToPixel: log axes work in log10 space,
// with non-positive values clamped to 1e-6.
function axisValue(value: number, log: boolean): number {
    return log ? Math.log10(Math.max(value, 1e-6)) : value;
}

function computeTotal(counts: Map<string, number[]>, bins: number): number[] {
    const t = new Array(bins).fill(0);
    counts.forEach((c) => c.forEach((v, i) => t[i] += v));
    return t;
}

function drawXHist(g: PIXI.Graphics, counts: Map<string, number[]>, bounds: PlotBounds, maxC: number, cm: Map<string, string>, cfg: CrossplotConfig, bins: number): void {
    const bw = bounds.width / bins, yBase = bounds.y - 4;
    counts.forEach((c, wid) => {
        const col = hexToTint(cm.get(wid) || 'var(--color-agent)');
        g.beginFill(col, 0.4); g.lineStyle(1, col, 0.6);
        c.forEach((n, i) => { if (n === 0) return; const h = (n / maxC) * 45; g.drawRect(cfg.xReversed ? bounds.x + bounds.width - (i + 1) * bw : bounds.x + i * bw, yBase - h, bw - 1, h); });
        g.endFill();
    });
}

function drawYHist(g: PIXI.Graphics, counts: Map<string, number[]>, bounds: PlotBounds, maxC: number, cm: Map<string, string>, cfg: CrossplotConfig, bins: number): void {
    const bh = bounds.height / bins, xBase = bounds.x + bounds.width + 4;
    counts.forEach((c, wid) => {
        const col = hexToTint(cm.get(wid) || 'var(--color-agent)');
        g.beginFill(col, 0.4); g.lineStyle(1, col, 0.6);
        c.forEach((n, i) => { if (n === 0) return; const w = (n / maxC) * 45; g.drawRect(xBase, cfg.yReversed ? bounds.y + i * bh : bounds.y + bounds.height - (i + 1) * bh, w, bh - 1); });
        g.endFill();
    });
}
