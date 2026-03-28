/**
 * Regression test: crossplot public API must remain stable.
 *
 * Any symbol removed from crossplot/index.ts will fail this test.
 * DO NOT add implementation tests here — this only guards the public surface.
 */
import { describe, it, expect } from 'vitest';
import * as crossplot from '../index';

describe('crossplot public API', () => {
    it('exports useCrossplotStore hook', () => {
        expect(typeof crossplot.useCrossplotStore).toBe('function');
    });

    it('exports template registry functions', () => {
        expect(typeof crossplot.getAllTemplates).toBe('function');
        expect(typeof crossplot.getTemplateForAxes).toBe('function');
    });

    it('exports theme objects with required shape', () => {
        expect(typeof crossplot.darkTheme).toBe('object');
        expect(crossplot.darkTheme).toHaveProperty('id');
        expect(crossplot.darkTheme).toHaveProperty('name');

        expect(typeof crossplot.northSeaTheme).toBe('object');
        expect(typeof crossplot.deuteranopiaTheme).toBe('object');
    });

    it('useCrossplotStore initializes with a chart', () => {
        const state = crossplot.useCrossplotStore.getState();
        expect(Array.isArray(state.charts)).toBe(true);
        expect(state.charts.length > 0).toBe(true);
    });
});
