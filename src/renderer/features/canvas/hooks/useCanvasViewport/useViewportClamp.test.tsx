// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasDocument, CurveData } from '../../../canvas-engine/models';
import { usePlottedDepthRange } from './usePlottedDepthRange';
import { useFullDepthRange } from './useFullDepthRange';
import { useViewportClamp } from './useViewportClamp';

function makeCanvas(canvasId: string, depthFrom: number, depthTo: number, curveId?: string): CanvasDocument {
    return {
        canvasId,
        name: canvasId,
        masterViewport: { depthFrom, depthTo },
        panels: [{
            panelId: 'panel-1',
            name: 'Panel 1',
            depthTrack: { width: 80 },
            tracks: curveId
                ? [{ trackId: 'track-1', width: 180, curves: [{ instanceId: `inst-${curveId}`, curveId, wellId: 'well-1' }] }]
                : [],
            viewport: { depthFrom, depthTo },
            linkedToMaster: true,
        }],
    } as unknown as CanvasDocument;
}

function makeCurveData(curveId: string, depthFrom: number, depthTo: number): CurveData {
    return {
        curveId,
        curveName: curveId,
        unit: 'gAPI',
        depthFrom,
        depthTo,
        depth: [depthFrom, depthTo],
        value: [1, 2],
        qualityFlags: [0, 0],
        minValue: 1,
        maxValue: 2,
        nullCount: 0,
        pointCount: 2,
    } as unknown as CurveData;
}

describe('useViewportClamp', () => {
    it('auto-fits to the full dataset range when the saved viewport does not cover it', () => {
        const updatePanelViewport = vi.fn();
        renderHook(() => useViewportClamp({
            activeCanvas: makeCanvas('canvas-1', 4500, 4750),
            activeCanvasId: 'canvas-1',
            fullDepthRange: { depthFrom: 4500, depthTo: 4778.29 },
            updatePanelViewport,
        }));

        expect(updatePanelViewport).toHaveBeenCalledWith('canvas-1', 'panel-1', { depthFrom: 4500, depthTo: 4778.29 });
    });

    it('does not refit once the viewport covers the range (no update loop)', () => {
        const updatePanelViewport = vi.fn();
        const fullDepthRange = { depthFrom: 4500, depthTo: 4778.29 };
        const { rerender } = renderHook(
            ({ canvas }: { canvas: CanvasDocument }) => useViewportClamp({
                activeCanvas: canvas, activeCanvasId: 'canvas-1', fullDepthRange, updatePanelViewport,
            }),
            { initialProps: { canvas: makeCanvas('canvas-1', 4500, 4750) } },
        );
        expect(updatePanelViewport).toHaveBeenCalledTimes(1);

        rerender({ canvas: makeCanvas('canvas-1', 4500, 4778.29) });
        expect(updatePanelViewport).toHaveBeenCalledTimes(1);
    });

    it('keeps a user zoomed-in viewport while the data range is unchanged', () => {
        const updatePanelViewport = vi.fn();
        const fullDepthRange = { depthFrom: 4500, depthTo: 4778.29 };
        const { rerender } = renderHook(
            ({ canvas }: { canvas: CanvasDocument }) => useViewportClamp({
                activeCanvas: canvas, activeCanvasId: 'canvas-1', fullDepthRange, updatePanelViewport,
            }),
            { initialProps: { canvas: makeCanvas('canvas-1', 4500, 4778.29) } },
        );
        expect(updatePanelViewport).not.toHaveBeenCalled();

        rerender({ canvas: makeCanvas('canvas-1', 4600, 4650) });
        expect(updatePanelViewport).not.toHaveBeenCalled();
    });

    it('refits when another canvas is opened even if the data range values match', () => {
        const updatePanelViewport = vi.fn();
        const fullDepthRange = { depthFrom: 4500, depthTo: 4778.29 };
        const { rerender } = renderHook(
            ({ canvasId, canvas }: { canvasId: string; canvas: CanvasDocument }) => useViewportClamp({
                activeCanvas: canvas, activeCanvasId: canvasId, fullDepthRange, updatePanelViewport,
            }),
            { initialProps: { canvasId: 'canvas-1', canvas: makeCanvas('canvas-1', 4500, 4778.29) } },
        );
        expect(updatePanelViewport).not.toHaveBeenCalled();

        rerender({ canvasId: 'canvas-2', canvas: makeCanvas('canvas-2', 0, 1000) });
        expect(updatePanelViewport).toHaveBeenCalledWith('canvas-2', 'panel-1', { depthFrom: 4500, depthTo: 4778.29 });
    });

    it('clamps a panned viewport back inside the data range once the range is known', () => {
        const updatePanelViewport = vi.fn();
        const fullDepthRange = { depthFrom: 4500, depthTo: 4750 };
        const { rerender } = renderHook(
            ({ canvas }: { canvas: CanvasDocument }) => useViewportClamp({
                activeCanvas: canvas, activeCanvasId: 'canvas-1', fullDepthRange, updatePanelViewport,
            }),
            { initialProps: { canvas: makeCanvas('canvas-1', 4500, 4750) } },
        );
        expect(updatePanelViewport).not.toHaveBeenCalled();

        rerender({ canvas: makeCanvas('canvas-1', 4400, 4600) });
        expect(updatePanelViewport).toHaveBeenCalledWith('canvas-1', 'panel-1', { depthFrom: 4500, depthTo: 4700 });
    });
});

describe('useFullDepthRange', () => {
    it('unions plotted curve data with every dataset under the well', () => {
        const canvas = makeCanvas('canvas-1', 4500, 4750, 'curve-1');
        const curveDataMapRef = { current: new Map([['curve-1', makeCurveData('curve-1', 4500, 4750)]]) };
        const wellDepthRangeByWellRef = { current: { 'well-1': { depthFrom: 4500, depthTo: 4778.29 } } };

        const { result } = renderHook(() => {
            const plottedDepthRange = usePlottedDepthRange({ activeCanvas: canvas, curveDataMapRef, curveDataVersion: 1 });
            return useFullDepthRange({ activeCanvas: canvas, curveDataVersion: 1, plottedDepthRange, wellDepthRangeByWellRef });
        });

        expect(result.current).toEqual({ depthFrom: 4500, depthTo: 4778.29 });
    });

    it('falls back to the plotted range when no well range is known yet', () => {
        const canvas = makeCanvas('canvas-1', 4500, 4750, 'curve-1');
        const curveDataMapRef = { current: new Map([['curve-1', makeCurveData('curve-1', 4502.5, 4752.5)]]) };
        const wellDepthRangeByWellRef = { current: {} };

        const { result } = renderHook(() => {
            const plottedDepthRange = usePlottedDepthRange({ activeCanvas: canvas, curveDataMapRef, curveDataVersion: 1 });
            return useFullDepthRange({ activeCanvas: canvas, curveDataVersion: 1, plottedDepthRange, wellDepthRangeByWellRef });
        });

        expect(result.current).toEqual({ depthFrom: 4502.5, depthTo: 4752.5 });
    });
});
