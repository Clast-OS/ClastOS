import { describe, expect, it, vi } from 'vitest';
import { handleCanvasActions } from './useCanvasKeyboardActions';
import { usePropertiesStore } from '../../../stores/propertiesStore';

describe('handleCanvasActions', () => {
    it('opens the zone creation exit choices on Escape', () => {
        let preventDefaultCalls = 0;
        let closeCalls = 0;
        const selectCurve = vi.fn();
        const selectTrack = vi.fn();
        const setZoneCreationExitPromptTrackId = vi.fn();
        const handled = handleCanvasActions({ key: 'Escape', preventDefault: () => { preventDefaultCalls += 1; } } as any, {
            activeCanvas: { canvasId: 'canvas-1', panels: [] },
            zoneCreationTrackId: 'zone-track',
            selectedCurveContext: null,
            selectedCurveSubItem: null,
            selectedTrack: null,
            pendingAdditiveSelectRef: { current: true },
            removeCurveFromTrack: vi.fn(),
            removeTrack: vi.fn(),
            selectCurve,
            selectTrack,
            setZoneCreationExitPromptTrackId,
            closePropertiesPanel: () => { closeCalls += 1; },
            setIsJumpDepthOpen: vi.fn(),
            addTrack: vi.fn(),
            applyCurveFill: vi.fn(),
        });
        expect(handled).toBe(true);
        expect(preventDefaultCalls).toBe(1);
        expect(closeCalls).toBe(0);
        expect(selectCurve).toHaveBeenCalledWith(null);
        expect(selectTrack).toHaveBeenCalledWith('zone-track');
        expect(setZoneCreationExitPromptTrackId).toHaveBeenCalledWith('zone-track');
        expect(usePropertiesStore.getState().context).toEqual({
            type: 'track',
            canvasId: 'canvas-1',
            trackId: 'zone-track',
        });
        usePropertiesStore.getState().clearContext();
    });
});
