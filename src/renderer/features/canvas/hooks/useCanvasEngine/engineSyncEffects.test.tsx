// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import type { MutableRefObject } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasEngine } from '../../../canvas-engine/CanvasEngine';
import type { CanvasDocument, CurveData } from '../../../canvas-engine/models';
import type { CanvasTheme } from '../../../crossplot/types';
import { useEngineSyncEffects } from './engineSyncEffects';

const canvas = {
    canvasId: 'canvas-1',
    panels: [],
    masterViewport: { depthFrom: 0, depthTo: 100 },
} as unknown as CanvasDocument;

const theme: CanvasTheme = {
    id: 'test', name: 'Test', background: '#0F1117', gridLines: '#222',
    wellPalette: [], gammaRay: '#16A34A', bulkDensity: '#94A3B8',
    neutronPorosity: '#06B6D4', deepResistivity: '#EF4444',
    mediumResistivity: '#F97316', shallowResistivity: '#EAB308',
    sonic: '#A855F7', caliper: '#F59E0B', fluidOil: '#84CC16',
    fluidGas: '#FACC15', fluidWater: '#38BDF8', fluidTransition: '#CBD5E1',
    sandstone: '#F59E0B', limestone: '#94A3B8', dolomite: '#06B6D4',
    selection: '#8B5CF6', depthBand: '#334155', agentPurple: '#8B5CF6',
};

function makeParams(engineRef: MutableRefObject<CanvasEngine | null>, version: number) {
    return {
        engineRef,
        engineReady: true,
        activeTheme: theme,
        activeWellId: null,
        activeCanvas: canvas,
        activeDepthRange: { depthFrom: 0, depthTo: 100 },
        curveDataMapRef: { current: new Map<string, CurveData>() },
        curveDataVersion: version,
        selectedTrackId: null,
        selectedCurveInstanceId: null,
        selectedCurveInstanceIds: [],
        unitSystem: 'ft' as const,
        crosshairEnabled: true,
        isVisible: true,
    };
}

describe('useEngineSyncEffects', () => {
    it('renders immediately when visible canvas data changes', () => {
        const setRenderingEnabled = vi.fn();
        const engine = {
            setCanvas: vi.fn(),
            setRenderingEnabled,
            setTheme: vi.fn(),
            setCrosshairEnabled: vi.fn(),
        } as unknown as CanvasEngine;
        const engineRef = { current: engine };
        const { rerender } = renderHook(
            ({ version }) => useEngineSyncEffects(makeParams(engineRef, version)),
            { initialProps: { version: 1 } },
        );

        setRenderingEnabled.mock.calls.length = 0;
        rerender({ version: 2 });

        expect(engine.setCanvas).toHaveBeenCalledTimes(2);
        expect(setRenderingEnabled).toHaveBeenCalledWith(true);
    });
});
