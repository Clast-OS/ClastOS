import type { UseCanvasEngineParams } from './types';
import { useEngineInit } from './engineInit';
import { useEngineSyncEffects } from './engineSyncEffects';
import { useEngineSelectionEffects } from './engineSelectionEffects';

export function useCanvasEngine(params: UseCanvasEngineParams) {
    const {
        containerRef, pendingAdditiveSelectRef, setCursorPosition, activeTheme,
        activeWellId, activeCanvas, activeDepthRange, curveDataMapRef,
        curveDataVersion, selectedTrackId, selectedCurveInstanceId,
        selectedCurveInstanceIds, unitSystem, crosshairEnabled, isVisible,
        selectedDepths, selectionColor, activeCanvasId, cursorDepth,
    } = params;

    const engineRef = useEngineInit(containerRef, pendingAdditiveSelectRef, setCursorPosition);

    useEngineSyncEffects({
        engineRef, activeTheme, activeWellId, activeCanvas, activeDepthRange,
        curveDataMapRef, curveDataVersion, selectedTrackId,
        selectedCurveInstanceId, selectedCurveInstanceIds, unitSystem,
        crosshairEnabled, isVisible,
    });

    useEngineSelectionEffects({
        engineRef, activeCanvas, activeCanvasId, cursorDepth, selectedDepths, selectionColor,
    });

    return { engineRef };
}

export type { UseCanvasEngineParams } from './types';
