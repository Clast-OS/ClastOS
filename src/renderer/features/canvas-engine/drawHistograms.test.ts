import { describe, expect, it } from 'vitest';
import type * as PIXI from 'pixi.js';

import { drawHistograms } from './drawHistograms';
import { xToPixel, yToPixel } from './crossplotCoordTransform';
import type { CrossplotConfig } from '../crossplot/types';

describe('drawHistograms', () => {
  it('draws legacy points when histogram flags and filter state are missing', () => {
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      { x: 100, y: 100, width: 200, height: 200 },
      { xMin: 0, xMax: 2, yMin: 0, yMax: 2 },
      { ...chart(), showXHist: undefined, showYHist: undefined } as unknown as CrossplotConfig,
      [
        { well_id: 'w1', x: 0.5, y: 1.5 },
        { well_id: 'w1', x: 1.5, y: 0.5 },
      ],
    );

    expect(xGraphics.rects.length > 0).toBe(true);
    expect(yGraphics.rects.length > 0).toBe(true);
  });

  it('does not draw histograms when toggles are explicitly disabled', () => {
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      { x: 100, y: 100, width: 200, height: 200 },
      { xMin: 0, xMax: 2, yMin: 0, yMax: 2 },
      { ...chart(), showXHist: false, showYHist: false },
      [{ well_id: 'w1', x: 0.5, y: 1.5, passes_filters: true }],
    );

    expect(xGraphics.rects.length).toBe(0);
    expect(yGraphics.rects.length).toBe(0);
  });

  it('excludes only explicitly filtered points', () => {
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      { x: 100, y: 100, width: 200, height: 200 },
      { xMin: 0, xMax: 2, yMin: 0, yMax: 2 },
      chart(),
      [
        { well_id: 'w1', x: 0.5, y: 1.5, passes_filters: false },
        { well_id: 'w1', x: 1.5, y: 0.5 },
      ],
    );

    expect(xGraphics.rects.length).toBe(1);
    expect(yGraphics.rects.length).toBe(1);
  });

  it('bins log-axis values in log space so wide-range data spreads across the histogram', () => {
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();
    // Log-uniform resistivity-style data across 0.2..2000: linear bins would
    // collapse >50% of it into bin 0 (a single slab); log bins spread it.
    const points = logSpread(500, 0.2, 2000, 12345).map((x, i) => ({
      well_id: 'w1', x, y: 0.1 + (i % 40) * 0.02,
    }));

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      { x: 100, y: 100, width: 500, height: 500 },
      { xMin: 0.2, xMax: 2000, yMin: 0, yMax: 1 },
      { ...chart(), xLog: true },
      points,
    );

    const distinctX = new Set(xGraphics.rects.map((r) => Math.round(r.x * 100)));
    expect(xGraphics.rects.length).toBeGreaterThan(0);
    expect(distinctX.size).toBeGreaterThan(10);
    // Log-uniform data must not pile into the first bins: the tallest bar
    // belongs somewhere in the middle, not at the left edge.
    expect(tallestBinIndex(xGraphics.rects, { origin: 100, size: 500, slot: 10 }, 'x')).toBeGreaterThanOrEqual(2);
  });

  it('bins log-axis y values in log space', () => {
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();
    const points = logSpread(200, 0.01, 1, 67890).map((y, i) => ({
      well_id: 'w1', x: 0.5 + (i % 20) * 0.05, y,
    }));

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      { x: 100, y: 100, width: 500, height: 500 },
      { xMin: 0, xMax: 2, yMin: 0.01, yMax: 1 },
      { ...chart(), yLog: true },
      points,
    );

    const distinctY = new Set(yGraphics.rects.map((r) => Math.round(r.y * 100)));
    expect(yGraphics.rects.length).toBeGreaterThan(0);
    expect(distinctY.size).toBeGreaterThan(10);
    expect(tallestBinIndex(yGraphics.rects, { origin: 100, size: 500, slot: 10 }, 'y')).toBeGreaterThanOrEqual(2);
  });

  it('clamps non-positive values on log axes instead of dropping them', () => {
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      { x: 100, y: 100, width: 200, height: 200 },
      // Auto-fit on a log axis can pad the viewport below zero; the scatter
      // clamps such values to the plot edge, so the histogram bins them too.
      { xMin: -10, xMax: 2000, yMin: 0, yMax: 2 },
      { ...chart(), xLog: true },
      [
        { well_id: 'w1', x: 0, y: 1 },
        { well_id: 'w1', x: -5, y: 1 },
        { well_id: 'w1', x: 10, y: 1 },
      ],
    );

    // Zero/negative x values clamp to the first bin (same as xToPixel):
    // bins aggregate per well, so bin 0 (two points) and the x=10 bin
    // produce two x bars, and the shared y value produces one y bar.
    expect(xGraphics.rects.length).toBe(2);
    expect(yGraphics.rects.length).toBe(1);
    expect(Math.min(...xGraphics.rects.map((r) => r.x))).toBeCloseTo(100, 5);
  });

  it('lines histogram bars up with scatter pixels on Pickett log axes', () => {
    // Full Pickett setup: both axes log, RT 0.2..2000, porosity 0.01..1.
    const bounds = { x: 100, y: 80, width: 400, height: 400 };
    const viewport = { xMin: 0.2, xMax: 2000, yMin: 0.01, yMax: 1 };
    const cfg = {
      ...chart(),
      xCurve: { curveId: 'x', curveName: 'RT' },
      yCurve: { curveId: 'y', curveName: 'PHIE' },
      xLog: true, yLog: true,
      pickettOverlay: { enabled: true, rw: 0.1, a: 1, m: 2, n: 2, saturationLines: [1, 0.5, 0.1] },
    };
    const xs = [0.3, 1, 3, 10, 30, 100, 300, 1000];
    const ys = [0.02, 0.05, 0.1, 0.2, 0.4, 0.8];
    const points = [
      ...xs.map((x, i) => ({ well_id: 'w1', x, y: 0.15 + i * 0.001 })),
      ...ys.map((y) => ({ well_id: 'w1', x: 5, y })),
    ];
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      bounds, viewport, cfg, points,
    );

    // Every sampled value must land inside its own bar's span, i.e. the bar
    // sits exactly where the scatter point plots.
    for (const x of xs) {
      const px = xToPixel(x, viewport, true, false, bounds);
      const bar = xGraphics.rects.find((r) => px >= r.x && px <= r.x + r.width + 1);
      expect(bar, `x=${x} pixel ${px.toFixed(1)} should sit inside a bar`).toBeDefined();
    }
    for (const y of ys) {
      const py = yToPixel(y, viewport, true, false, bounds);
      const bar = yGraphics.rects.find((r) => py >= r.y && py <= r.y + r.height + 1);
      expect(bar, `y=${y} pixel ${py.toFixed(1)} should sit inside a bar`).toBeDefined();
    }
    // And the bars spread across the margins instead of piling at one edge.
    expect(new Set(xGraphics.rects.map((r) => Math.round(r.x))).size).toBeGreaterThanOrEqual(xs.length - 1);
  });

  it('draws bars on intentionally inverted NPHI/DT axes', () => {
    // axisDefaults assigns inverted bounds (NPHI 0.45 -> -0.15) with the
    // reversed flag; the range check must accept them or no bar draws at all.
    const bounds = { x: 100, y: 80, width: 400, height: 400 };
    const viewport = { xMin: 0.45, xMax: -0.15, yMin: 1.5, yMax: 3 };
    const cfg = { ...chart(), xReversed: true };
    const xs = [0.4, 0.3, 0.2, 0.1, 0.0];
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      bounds, viewport, cfg,
      xs.map((x) => ({ well_id: 'w1', x, y: 2 })),
    );

    expect(xGraphics.rects.length).toBe(xs.length);
    for (const x of xs) {
      const px = xToPixel(x, viewport, false, true, bounds);
      const bar = xGraphics.rects.find((r) => px >= r.x && px <= r.x + r.width + 1);
      expect(bar, `x=${x} pixel ${px.toFixed(1)} should sit inside a bar`).toBeDefined();
    }
  });

  it('draws bars on an inverted sonic y axis', () => {
    const bounds = { x: 100, y: 80, width: 400, height: 400 };
    const viewport = { xMin: 0, xMax: 2, yMin: 140, yMax: 40 };
    const cfg = { ...chart(), yReversed: true };
    const ys = [130, 110, 90, 70, 50];
    const xGraphics = fakeGraphics();
    const yGraphics = fakeGraphics();

    drawHistograms(
      xGraphics as unknown as PIXI.Graphics,
      yGraphics as unknown as PIXI.Graphics,
      bounds, viewport, cfg,
      ys.map((y) => ({ well_id: 'w1', x: 1, y })),
    );

    expect(yGraphics.rects.length).toBe(ys.length);
    for (const y of ys) {
      const py = yToPixel(y, viewport, false, true, bounds);
      const bar = yGraphics.rects.find((r) => py >= r.y && py <= r.y + r.height + 1);
      expect(bar, `y=${y} pixel ${py.toFixed(1)} should sit inside a bar`).toBeDefined();
    }
  });
});

function logSpread(n: number, min: number, max: number, seed: number): number[] {
  const values: number[] = [];
  let state = seed;
  for (let i = 0; i < n; i++) {
    state = (state * 16807) % 2147483647;
    values.push(Math.exp(Math.log(min) + (state / 2147483647) * (Math.log(max) - Math.log(min))));
  }
  return values;
}

function tallestBinIndex(
  rects: Array<{ x: number; y: number; width: number; height: number }>,
  layout: { origin: number; size: number; slot: number },
  axis: 'x' | 'y',
): number {
  // Bar height (x hist) / width (y hist) is proportional to bin count, so
  // the tallest bar marks the fullest bin. X bins run left-to-right,
  // Y bins run bottom-to-top.
  const tallest = rects.reduce((best, r) => {
    const size = axis === 'x' ? r.height : r.width;
    const bestSize = axis === 'x' ? best.height : best.width;
    return size > bestSize ? r : best;
  });
  if (axis === 'x') return Math.round((tallest.x - layout.origin) / layout.slot);
  return Math.round((layout.origin + layout.size - tallest.y) / layout.slot) - 1;
}

function fakeGraphics() {
  return {
    rects: [] as Array<{ x: number; y: number; width: number; height: number }>,
    beginFill: () => undefined,
    clear: () => undefined,
    drawRect(x: number, y: number, width: number, height: number) {
      this.rects.push({ x, y, width, height });
    },
    endFill: () => undefined,
    lineStyle: () => undefined,
  };
}

function chart(): CrossplotConfig {
  return {
    chartId: 'chart-1',
    name: 'Crossplot',
    datasets: [{ selectionId: 's1', wellId: 'w1', wellName: 'Well 1', datasetId: null, datasetName: 'All datasets', color: '#10B981', visible: true }],
    xCurve: { curveId: 'x', curveName: 'NPHI' },
    yCurve: { curveId: 'y', curveName: 'RHOB' },
    colorCurve: null,
    xLog: false,
    yLog: false,
    xReversed: false,
    yReversed: false,
    xMin: null,
    xMax: null,
    yMin: null,
    yMax: null,
    colorBy: 'well',
    colorRamp: 'blue_red',
    colorMin: null,
    colorMax: null,
    intervalMode: 'full',
    zoneDatasetName: null,
    zoneNames: [],
    filters: [],
    groups: [],
    trendlines: [],
    pointSize: 3,
    showXHist: true,
    showYHist: true,
    showMineralLines: false,
    hasY2: false,
    showCoreData: false,
    pointShape: 'Circle',
    filteredOpacity: 15,
    pointBorderWidth: 0,
    pointBorderColor: '#000000',
    gridColor: 'var(--color-scrollbar-thumb)',
    gridWidth: 1,
    gridType: 'solid',
    gridLines: 10,
    lightMode: false,
  };
}
