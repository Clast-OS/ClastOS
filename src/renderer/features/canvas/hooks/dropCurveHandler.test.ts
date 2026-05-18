import { describe, expect, it, vi } from 'vitest';
import { fetchBackendJson } from '../../../lib/backendClient';
import { handleDropCurve } from './dropCurveHandler';

vi.mock('../../../lib/backendClient', () => ({
    fetchBackendJson: vi.fn(),
}));

describe('handleDropCurve', () => {
    it('initializes an empty canvas viewport from the first dropped curve', async () => {
        const fetchBackendJsonMock = fetchBackendJson as unknown as {
            mockResolvedValue: (value: unknown) => void;
        };
        fetchBackendJsonMock.mockResolvedValue([
            {
                curve_id: 'curve-1',
                curve_name: 'GR',
                unit: 'gAPI',
                depth_from: 4500,
                depth_to: 4700,
                display_defaults: {
                    color_hex: '#00FF00',
                    scale_min: 0,
                    scale_max: 150,
                    scale_type: 'linear',
                    scale_reversed: false,
                },
            },
        ]);

        const addTrack = vi.fn(() => 'track-1');
        const addCurveToTrack = vi.fn();
        const updatePanelViewport = vi.fn();

        await handleDropCurve({
            payload: {
                curveId: 'curve-1',
                curveName: 'GR',
                unit: 'gAPI',
                wellId: 'well-1',
                wellName: 'Well 1',
            },
            dropX: 120,
            curveMetadataByWellRef: { current: {} },
            engineRef: { current: null },
            activeCanvas: {
                canvasId: 'canvas-1',
                panels: [{
                    panelId: 'panel-1',
                    tracks: [],
                }],
            },
            nextCanvasName: 'Canvas 2',
            createCanvas: vi.fn(),
            setActiveCanvas: vi.fn(),
            setActiveWell: vi.fn(),
            addTrack,
            addCurveToTrack,
            updatePanelViewport,
        });

        expect(addTrack).toHaveBeenCalledWith('canvas-1', 'panel-1', undefined);
        expect(addCurveToTrack).toHaveBeenCalledWith(
            'canvas-1',
            'panel-1',
            'track-1',
            {
                color: '#00FF00',
                curveId: 'curve-1',
                curveName: 'GR',
                lineWidth: 2,
                opacity: 1,
                scaleMax: 150,
                scaleMin: 0,
                scaleReversed: false,
                scaleType: 'linear',
                unit: 'gAPI',
                visible: true,
                wellId: 'well-1',
                wellName: 'Well 1',
            },
        );
        expect(updatePanelViewport).toHaveBeenCalledWith('canvas-1', 'panel-1', {
            depthFrom: 4500,
            depthTo: 4700,
        });
    });
});
