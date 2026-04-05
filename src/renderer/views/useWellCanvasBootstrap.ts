import { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../shared/stores/appStore';
import { useProjectStore } from '../shared/stores/projectStore';
import { useCanvasStoreSelectors } from '../features/canvas/hooks/useCanvasStoreSelectors';
import { useCanvasStore } from '../stores/canvasStore';
import { nextDefaultCanvasName } from '../stores/slices/canvasFactory';
import { useNextCanvasName } from './useCanvasViewSelectors';
import { useWellCanvasViewState } from './useWellCanvasViewState';
import { usePlotInstance } from '../hooks/usePlotInstance';
import { usePlotInstanceStore } from '../stores/plotInstanceStore';
import type { PlotComponentProps } from '../plots/types';
import type { CanvasEngine } from '../features/canvas-engine/CanvasEngine';
import type { WellCanvasCurveMetadata } from './wellCanvasCurveMetadata';

type PlotCfg = Pick<PlotComponentProps, 'documentId' | 'config' | 'onConfigChange'>;

function assignFreeCanvasOrCreateEmpty(updateInstance: (u: { canvasId: string }) => void): void {
    const canvases = useCanvasStore.getState().canvases;
    const allInstances = usePlotInstanceStore.getState().instances;
    const usedIds = new Set(
        Object.values(allInstances).map((i) => i.canvasId).filter((id): id is string => Boolean(id)),
    );
    const free = canvases.find((c) => !usedIds.has(c.canvasId));
    if (free) {
        updateInstance({ canvasId: free.canvasId });
        return;
    }
    const st = useCanvasStore.getState();
    const newId = st.createCanvas(nextDefaultCanvasName(st.canvases));
    updateInstance({ canvasId: newId });
}

export function useWellCanvasBootstrap({ documentId, config, onConfigChange }: PlotCfg) {
    const { instance, updateInstance } = usePlotInstance({ documentId, config, onConfigChange }, 'well_canvas');
    const s = useWellCanvasViewState();
    const activeTheme = useAppStore((st) => st.activeTheme);
    const { selectedDepths, selectionColor } = useAppStore(useShallow((st) => ({ selectedDepths: st.selectedDepths, selectionColor: st.selectionColor })));
    const { currentProjectPath, activeProject } = useProjectStore(useShallow((st) => ({ currentProjectPath: st.currentProjectPath, activeProject: st.activeProject })));
    const store = useCanvasStoreSelectors();
    const nextCanvasName = useNextCanvasName(store.canvases);
    const hasLoadedRef = useRef(false);
    const engineRef = useRef<CanvasEngine | null>(null);
    const curveMetadataByWellRef = useRef<Record<string, WellCanvasCurveMetadata[]>>({});
    const [, setLocalError] = useState<string | null>(null);
    const canvasId = instance?.canvasId ?? null;

    useEffect(() => {
        if (!instance) return;
        if (instance.canvasId) return;
        if (hasLoadedRef.current) return;
        hasLoadedRef.current = true;
        if (store.canvases.length === 0) {
            useCanvasStore.getState().loadCanvasesFromDB().then(() => {
                assignFreeCanvasOrCreateEmpty(updateInstance);
            });
            return;
        }
        assignFreeCanvasOrCreateEmpty(updateInstance);
    }, []);

    const activeCanvas = canvasId ? store.canvases.find((c) => c.canvasId === canvasId) ?? null : null;

    return {
        instance, updateInstance, s, activeTheme, selectedDepths, selectionColor, currentProjectPath, activeProject,
        store, nextCanvasName, engineRef, curveMetadataByWellRef, setLocalError, canvasId, activeCanvas,
    };
}
