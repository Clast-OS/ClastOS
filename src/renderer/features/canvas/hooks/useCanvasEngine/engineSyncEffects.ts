import { useEffect } from 'react';
import type { MutableRefObject } from 'react';
import type { CanvasEngine } from '../../../canvas-engine/CanvasEngine';
import type { CanvasDocument, CurveData } from '../../../canvas-engine/models';
import { formationTopsApi } from '../../../../lib/formationTopsApi';

import type { CanvasTheme } from '../../../crossplot/types';

interface Params {
    engineRef: MutableRefObject<CanvasEngine | null>;
    engineReady: boolean;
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
}

export function useEngineSyncEffects({
    engineRef, engineReady, activeTheme, activeWellId, activeCanvas, activeDepthRange,
    curveDataMapRef, curveDataVersion, selectedTrackId, selectedCurveInstanceId,
    selectedCurveInstanceIds, unitSystem, crosshairEnabled, isVisible,
}: Params) {
    useEffect(() => {
        if (engineRef.current && activeTheme) engineRef.current.setTheme(activeTheme);
    }, [engineReady, activeTheme]);

    useEffect(() => {
        if (!engineRef.current || !activeWellId) return;
        const controller = new AbortController();
        formationTopsApi.getFormationTops(activeWellId, controller.signal)
            .then((response: any) => {
                if (!controller.signal.aborted && engineRef.current) {
                    const tops = (response.formation_tops ?? []).map((top: any) => ({
                        top_id: '', formation_name: top.formation_name,
                        top_depth_md: top.depth, base_depth_md: null,
                        group_name: null, lithology: null,
                        confidence: 'medium' as const, method: null,
                        notes: null,
                        interpretation_date: new Date().toISOString().split('T')[0],
                    }));
                    engineRef.current!.setFormationTops(tops);
                }
            }).catch((err: unknown) => {
                if (err instanceof Error && err.name !== 'AbortError')
                    console.error('Failed to load formation tops:', err);
            });
        return () => controller.abort();
    }, [engineReady, activeWellId]);

    useEffect(() => {
        engineRef.current?.setCrosshairEnabled(crosshairEnabled);
    }, [engineReady, crosshairEnabled]);

    useEffect(() => {
        const engine = engineRef.current;
        if (!engine) return;
        engine.setCanvas(activeCanvas, curveDataMapRef.current,
            activeDepthRange, selectedTrackId, selectedCurveInstanceId,
            selectedCurveInstanceIds, unitSystem);
        if (isVisible) engine.setRenderingEnabled(true);
    }, [engineReady, activeCanvas, activeDepthRange, curveDataVersion, selectedTrackId,
        selectedCurveInstanceId, selectedCurveInstanceIds, unitSystem, isVisible]);

    useEffect(() => {
        engineRef.current?.setRenderingEnabled(isVisible);
    }, [engineReady, isVisible]);
}
