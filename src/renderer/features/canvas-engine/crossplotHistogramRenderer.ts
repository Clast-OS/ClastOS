import * as PIXI from 'pixi.js';
import type { CrossplotConfig, CrossplotPoint } from '../crossplot/types';
import type { ViewportRange, PlotBounds } from './crossplotEngineTypes';

function hexToNumber(hex: string): number {
    return parseInt(hex.replace('#', ''), 16);
}

export function drawHistograms(
    histXGraphics: PIXI.Graphics,
    histYGraphics: PIXI.Graphics,
    viewport: ViewportRange,
    config: CrossplotConfig,
    points: CrossplotPoint[],
    plotBounds: PlotBounds,
): void {
    histXGraphics.clear();
    histYGraphics.clear();
    if (!points.length) return;

    const bins = 50;
    const { xMin, xMax, yMin, yMax } = viewport;
    const wellCountsX = new Map<string, number[]>();
    const wellCountsY = new Map<string, number[]>();
    const visibleWellIds = new Set(config.datasets.filter(d => d.visible).map(d => d.wellId));
    const wellColorMap = new Map(config.datasets.map(d => [d.wellId, d.color]));

    points.forEach(p => {
        if (!visibleWellIds.has(p.well_id)) return;
        if (!p.passes_filters) return;
        if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) {
            const xIdx = Math.floor(((p.x - xMin) / (xMax - xMin)) * bins);
            const yIdx = Math.floor(((p.y - yMin) / (yMax - yMin)) * bins);
            if (xIdx >= 0 && xIdx < bins) {
                if (!wellCountsX.has(p.well_id)) wellCountsX.set(p.well_id, new Array(bins).fill(0));
                wellCountsX.get(p.well_id)![xIdx]++;
            }
            if (yIdx >= 0 && yIdx < bins) {
                if (!wellCountsY.has(p.well_id)) wellCountsY.set(p.well_id, new Array(bins).fill(0));
                wellCountsY.get(p.well_id)![yIdx]++;
            }
        }
    });

    const totalX = new Array(bins).fill(0);
    const totalY = new Array(bins).fill(0);
    wellCountsX.forEach(counts => counts.forEach((c, i) => totalX[i] += c));
    wellCountsY.forEach(counts => counts.forEach((c, i) => totalY[i] += c));
    const maxCountX = Math.max(...totalX, 1);
    const maxCountY = Math.max(...totalY, 1);

    if (config.showXHist) {
        const histHeight = 45;
        const barWidth = plotBounds.width / bins;
        const yBase = plotBounds.y - 4;
        wellCountsX.forEach((counts, wellId) => {
            const colorNum = hexToNumber(wellColorMap.get(wellId) || '#8B5CF6');
            histXGraphics.beginFill(colorNum, 0.4);
            histXGraphics.lineStyle(1, colorNum, 0.6);
            counts.forEach((count, i) => {
                if (count === 0) return;
                const h = (count / maxCountX) * histHeight;
                const x = config.xReversed
                    ? plotBounds.x + plotBounds.width - (i + 1) * barWidth
                    : plotBounds.x + i * barWidth;
                histXGraphics.drawRect(x, yBase - h, barWidth - 1, h);
            });
            histXGraphics.endFill();
        });
    }

    if (config.showYHist) {
        const histWidth = 45;
        const barHeight = plotBounds.height / bins;
        const xBase = plotBounds.x + plotBounds.width + 4;
        wellCountsY.forEach((counts, wellId) => {
            const colorNum = hexToNumber(wellColorMap.get(wellId) || '#8B5CF6');
            histYGraphics.beginFill(colorNum, 0.4);
            histYGraphics.lineStyle(1, colorNum, 0.6);
            counts.forEach((count, i) => {
                if (count === 0) return;
                const w = (count / maxCountY) * histWidth;
                const y = config.yReversed
                    ? plotBounds.y + i * barHeight
                    : plotBounds.y + plotBounds.height - (i + 1) * barHeight;
                histYGraphics.drawRect(xBase, y, w, barHeight - 1);
            });
            histYGraphics.endFill();
        });
    }
}

export function getHistograms(
    viewport: ViewportRange,
    points: CrossplotPoint[],
    bins = 50,
): { x: number[]; y: number[] } {
    if (!points.length) return { x: [], y: [] };
    const xBins = new Array(bins).fill(0);
    const yBins = new Array(bins).fill(0);
    const { xMin, xMax, yMin, yMax } = viewport;
    points.forEach(p => {
        if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) {
            const xIdx = Math.floor(((p.x - xMin) / (xMax - xMin)) * bins);
            const yIdx = Math.floor(((p.y - yMin) / (yMax - yMin)) * bins);
            if (xIdx >= 0 && xIdx < bins) xBins[xIdx]++;
            if (yIdx >= 0 && yIdx < bins) yBins[yIdx]++;
        }
    });
    return { x: xBins, y: yBins };
}
