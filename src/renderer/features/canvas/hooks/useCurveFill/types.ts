import type { CanvasDocument } from '../../../canvas-engine/models';

export interface UseCurveFillParams {
    activeCanvasId: string | null;
    activeCanvas: CanvasDocument | null;
    activeDepthRange: { depthFrom: number; depthTo: number } | null;
    curveDataMapRef: React.MutableRefObject<Map<string, any>>;
    fillOrderSeedRef: React.MutableRefObject<number>;
    updateCurveProperties: (canvasId: string, panelId: string, trackId: string, instanceId: string, updates: any) => void;
    updatePrimaryViewport: (depthFrom: number, depthTo: number) => void;
    setError: (msg: string) => void;
}
