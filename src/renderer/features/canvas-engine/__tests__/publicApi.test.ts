/**
 * Regression test: canvas-engine public API must remain stable.
 *
 * Any symbol removed from canvas-engine/index.ts will fail this test, forcing
 * agents to explicitly acknowledge the breaking change.
 *
 * DO NOT add implementation tests here — this file only guards the public surface.
 */
import { describe, it, expect } from 'vitest';
import * as canvasEngine from '../index';

describe('canvas-engine public API', () => {
    it('exports CanvasEngine class', () => {
        expect(typeof canvasEngine.CanvasEngine).toBe('function');
    });

    it('exports CurveTrack class', () => {
        expect(typeof canvasEngine.CurveTrack).toBe('function');
    });

    it('exports CrossplotEngine class', () => {
        expect(typeof canvasEngine.CrossplotEngine).toBe('function');
    });

    it('exports DepthTrack class', () => {
        expect(typeof canvasEngine.DepthTrack).toBe('function');
    });

    it('exports DEPTH_TRACK_WIDTH and HEADER_HEIGHT constants', () => {
        expect(typeof canvasEngine.DEPTH_TRACK_WIDTH).toBe('number');
        expect(typeof canvasEngine.HEADER_HEIGHT).toBe('number');
    });

    it('exports CANVAS_LAYOUT_TEMPLATES map', () => {
        expect(typeof canvasEngine.CANVAS_LAYOUT_TEMPLATES).toBe('object');
        expect(canvasEngine.CANVAS_LAYOUT_TEMPLATES).toBeTruthy();
    });

    it('exports CURVE_PRESETS non-empty array', () => {
        expect(Array.isArray(canvasEngine.CURVE_PRESETS)).toBe(true);
        expect(canvasEngine.CURVE_PRESETS.length > 0).toBe(true);
    });

    it('exports viewport math utilities', () => {
        expect(typeof canvasEngine.depthToPixel).toBe('function');
        expect(typeof canvasEngine.pixelToDepth).toBe('function');
        expect(typeof canvasEngine.valueToPixel).toBe('function');
        expect(typeof canvasEngine.findNearestDepth).toBe('function');
    });
});
