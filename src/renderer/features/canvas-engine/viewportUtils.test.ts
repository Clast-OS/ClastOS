import { describe, expect, it } from 'vitest';

import { clampViewport, calculateTickInterval, depthToPixel, findNearestDepth, pixelToDepth, zoomViewport } from './viewportUtils';
import type { ViewportState } from '../../stores/canvasStore';

describe('viewportUtils', () => {
    it('depthToPixel and pixelToDepth are inverse operations', () => {
        const viewport: ViewportState = {
            depthFrom: 1000,
            depthTo: 1200,
            pixelsPerUnit: 2,
        };
        const headerHeight = 40;
        const depth = 1075;

        const y = depthToPixel(depth, viewport, headerHeight);
        const resolvedDepth = pixelToDepth(y, viewport, headerHeight);

        expect(resolvedDepth).toBe(depth);
    });

    it('calculateTickInterval returns correct intervals', () => {
        expect(calculateTickInterval(12)).toBe(1);
        expect(calculateTickInterval(2)).toBe(10);
        expect(calculateTickInterval(0.5)).toBe(100);
        expect(calculateTickInterval(0.05)).toBe(1000);
    });

    it('findNearestDepth returns correct index', () => {
        const depths = [100, 100.5, 101, 101.5, 102];

        expect(findNearestDepth(depths, 100.6)).toBe(1);
        expect(findNearestDepth(depths, 101.4)).toBe(3);
        expect(findNearestDepth(depths, 99)).toBe(0);
    });

    it('zoomViewport preserves anchor depth', () => {
        const viewport: ViewportState = {
            depthFrom: 1000,
            depthTo: 1200,
            pixelsPerUnit: 4,
        };
        const height = 800;
        const anchorY = 300;
        const anchorDepthBefore = pixelToDepth(anchorY, viewport, 0);

        const zoomed = zoomViewport(viewport, 2, anchorY, height);
        const anchorDepthAfter = pixelToDepth(anchorY, zoomed, 0);

        expect(anchorDepthAfter).toBeCloseTo(anchorDepthBefore, 10);
    });

    it('clampViewport prevents out-of-bounds', () => {
        const viewport: ViewportState = {
            depthFrom: 50,
            depthTo: 150,
            pixelsPerUnit: 4,
        };

        const clampedTop = clampViewport(viewport, 100, 300, 400);
        expect(clampedTop.depthFrom).toBe(100);

        const clampedBottom = clampViewport(
            {
                depthFrom: 260,
                depthTo: 360,
                pixelsPerUnit: 4,
            },
            100,
            300,
            400,
        );
        expect(clampedBottom.depthTo).toBe(300);
    });
});
