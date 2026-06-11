import { describe, expect, it, vi } from 'vitest';
import { removeCurvesById, removeWellsById } from './loadCanvasDataHelpers';

describe('loadCanvasDataHelpers', () => {
    it('does not remove workflow user-node output curves during stale cleanup', () => {
        const remove = vi.fn();
        const canvas = {
            canvasId: 'canvas-1',
            panels: [{
                panelId: 'panel-1',
                tracks: [
                    {
                        trackId: 'input-track',
                        curves: [{ curveId: 'stale', wellId: 'well-1', instanceId: 'input-curve' }],
                    },
                    {
                        trackId: 'output-track',
                        meta: { userNodeWellCanvasOutputBinding: { bindingId: 'binding-1' } },
                        curves: [{ curveId: 'stale', wellId: 'well-1', instanceId: 'output-curve' }],
                    },
                ],
            }],
        };

        removeCurvesById(canvas, ['stale'], remove);

        expect(remove).toHaveBeenCalledTimes(1);
        expect(remove).toHaveBeenCalledWith('canvas-1', 'panel-1', 'input-track', 'input-curve');
    });

    it('does not remove workflow user-node output tracks when well metadata is temporarily missing', () => {
        const remove = vi.fn();
        const canvas = {
            canvasId: 'canvas-1',
            panels: [{
                panelId: 'panel-1',
                tracks: [{
                    trackId: 'output-track',
                    meta: { userNodeWellCanvasOutputBinding: { bindingId: 'binding-1' } },
                    curves: [{ curveId: 'out-1', wellId: 'well-1', instanceId: 'output-curve' }],
                }],
            }],
        };

        removeWellsById(canvas, new Set(['well-1']), remove);

        expect(remove).not.toHaveBeenCalled();
    });
});
