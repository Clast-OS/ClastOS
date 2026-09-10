import { describe, expect, it } from 'vitest';
import type * as PIXI from 'pixi.js';

import { drawHistograms } from './drawHistograms';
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
});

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
