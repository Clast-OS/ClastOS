import { describe, expect, it, vi } from 'vitest';
import { handleCanvasActions } from './useCanvasKeyboardActions';

describe('handleCanvasActions', () => {
    it('reopens the zonation track on Escape during zone creation', () => {
        let preventDefaultCalls = 0;
        const preventDefault = () => { preventDefaultCalls += 1; };
        const selectCurve = vi.fn();
        const selectTrack = vi.fn();
        let closeCalls = 0;
        const closePropertiesPanel = () => { closeCalls += 1; };
        const pendingAdditiveSelectRef = { current: true };
        const handled = handleCanvasActions({ key: 'Escape', preventDefault } as any, {
            activeCanvas: null,
            zoneCreationTrackId: 'zone-track',
            selectedCurveContext: null,
            selectedCurveSubItem: null,
            selectedTrack: null,
            pendingAdditiveSelectRef,
            removeCurveFromTrack: vi.fn(),
            removeTrack: vi.fn(),
            selectCurve,
            selectTrack,
            closePropertiesPanel,
            setIsJumpDepthOpen: vi.fn(),
            addTrack: vi.fn(),
            applyCurveFill: vi.fn(),
        });
        expect(handled).toBe(true);
        expect(preventDefaultCalls).toBe(1);
        expect(selectCurve).toHaveBeenCalledWith(null);
        expect(selectTrack).toHaveBeenCalledWith('zone-track');
        expect(closeCalls).toBe(0);
        expect(pendingAdditiveSelectRef.current).toBe(false);
    });
});
