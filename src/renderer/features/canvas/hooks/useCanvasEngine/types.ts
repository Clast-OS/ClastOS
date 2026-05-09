import type { CanvasDocument, CurveData } from '../../../canvas-engine/models';
import type { CanvasEngine } from '../../../canvas-engine/CanvasEngine';
import type { CanvasTheme } from '../../../crossplot/types';
import type { MutableRefObject } from 'react';

export interface UseCanvasEngineParams {
    engineRef: MutableRefObject<CanvasEngine | null>;
    containerRef: MutableRefObject<HTMLDivElement | null>;
    pendingAdditiveSelectRef: MutableRefObject<boolean>;
    setCursorPosition: (pos: { x: number; y: number } | null) => void;
    activeTheme: CanvasTheme;
    activeWellId: string | null;
    activeCanvas: CanvasDocument | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    curveDataMapRef: MutableRefObject<Map<string, CurveData>>;
    curveDataVersion: number;
    selectedTrackId: string | null;
    selectedCurveInstanceId: string | null;
    selectedCurveInstanceIds: string[];
    unitSystem: 'ft' | 'm' | null;
    crosshairEnabled: boolean;
    isVisible: boolean;
    selectedDepths: string[];
    selectionColor: string;
    activeCanvasId: string | null;
    cursorDepth: number | null;
}
