import { useEffect, useRef } from 'react';
import { useCanvasStore } from '../../../../stores/canvasStore';
import type { CanvasEngine } from '../../../canvas-engine/CanvasEngine';
import type { CanvasDocument } from '../../../canvas-engine/models';
import type { MutableRefObject } from 'react';

interface Params {
    engineRef: MutableRefObject<CanvasEngine | null>;
    engineReady: boolean;
    activeCanvas: CanvasDocument | null;
    activeCanvasId: string | null;
    cursorDepth: number | null;
    selectedDepths: string[];
    selectionColor: string;
}

export function useEngineSelectionEffects({
    engineRef, engineReady, activeCanvas, activeCanvasId, cursorDepth, selectedDepths, selectionColor,
}: Params) {
    const linkedSelectionSignatureRef = useRef('');

    useEffect(() => {
        engineRef.current?.setSelectedDepths(selectedDepths || [], selectionColor);
    }, [engineReady, selectedDepths, selectionColor]);

    useEffect(() => {
        if (!activeCanvasId || !activeCanvas || cursorDepth === null) {
            if (linkedSelectionSignatureRef.current !== '') {
                useCanvasStore.getState().clearLinkedSelection();
                linkedSelectionSignatureRef.current = '';
            }
            return;
        }
        const visibleCurveInstanceIds = activeCanvas.panels.flatMap((p: any) =>
            p.tracks.flatMap((t: any) => t.curves.filter((c: any) => c.visible)
                .map((c: any) => c.instanceId)));
        const selectionDepth = Number(cursorDepth.toFixed(2));
        const signature = `${activeCanvasId}|${selectionDepth}|${visibleCurveInstanceIds.join(',')}`;
        if (signature === linkedSelectionSignatureRef.current) return;
        linkedSelectionSignatureRef.current = signature;
        useCanvasStore.getState().setLinkedSelection({
            sourceCanvasId: activeCanvasId, depthFrom: selectionDepth,
            depthTo: selectionDepth, curveInstanceIds: visibleCurveInstanceIds,
        });
    }, [activeCanvas, activeCanvasId, cursorDepth]);

    return { linkedSelectionSignatureRef };
}
