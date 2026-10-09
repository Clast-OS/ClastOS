import { useCallback, useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../shared/stores/appStore';
import { useProjectStore } from '../shared/stores/projectStore';
import { useCanvasStoreSelectors } from '../features/canvas/hooks/useCanvasStoreSelectors';
import { useCanvasStore } from '../stores/canvasStore';
import { bindCanvasToWellCanvasTab } from '../stores/wellCanvasTabs';
import { nextDefaultCanvasName } from '../stores/slices/canvasFactory';
import { useNextCanvasName } from './useCanvasViewSelectors';
import { useWellCanvasViewState } from './useWellCanvasViewState';
import { usePlotInstance } from '../hooks/usePlotInstance';
import { usePlotInstanceStore } from '../stores/plotInstanceStore';
import type { PlotComponentProps } from '../plots/types';
import type { CanvasEngine } from '../features/canvas-engine/CanvasEngine';
import type { WellCanvasCurveMetadata } from './wellCanvasCurveMetadata';

type PlotCfg = Pick<PlotComponentProps, 'documentId' | 'config' | 'onConfigChange'>;

function assignFreeCanvasOrCreateEmpty(bindCanvas: (canvasId: string) => void): void {
    const canvases = useCanvasStore.getState().canvases;
    const allInstances = usePlotInstanceStore.getState().instances;
    const usedIds = new Set(
        Object.values(allInstances).map((i) => i.canvasId).filter((id): id is string => Boolean(id)),
    );
    const free = canvases.find((c) => !usedIds.has(c.canvasId));
    if (free) {
        bindCanvas(free.canvasId);
        return;
    }
    const st = useCanvasStore.getState();
    const newId = st.createCanvas(nextDefaultCanvasName(st.canvases));
    bindCanvas(newId);
}

export function useWellCanvasBootstrap({ documentId, config, onConfigChange }: PlotCfg) {
    const { instance, updateInstance } = usePlotInstance({ documentId, config, onConfigChange }, 'well_canvas');
    const s = useWellCanvasViewState();
    const activeTheme = useAppStore((st) => st.activeTheme);
    const { selectedDepths, selectionColor } = useAppStore(useShallow((st) => ({ selectedDepths: st.selectedDepths, selectionColor: st.selectionColor })));
    const { currentProjectPath, activeProject } = useProjectStore(useShallow((st) => ({ currentProjectPath: st.currentProjectPath, activeProject: st.activeProject })));
    const store = useCanvasStoreSelectors();
    const nextCanvasName = useNextCanvasName(store.canvases);
    const engineRef = useRef<CanvasEngine | null>(null);
    const curveMetadataByWellRef = useRef<Record<string, WellCanvasCurveMetadata[]>>({});
    const [, setLocalError] = useState<string | null>(null);
    const canvasId = instance?.canvasId ?? null;

    const activeCanvas = canvasId ? store.canvases.find((c) => c.canvasId === canvasId) ?? null : null;

    // Dual-writes the tab binding: live plot instance (drives this view) plus
    // the workspace layout config (survives reload, lets tab lookup find it).
    const bindCanvasToView = useCallback((nextCanvasId: string) => {
        bindCanvasToWellCanvasTab(documentId, nextCanvasId);
    }, [documentId]);

    useEffect(() => {
        if (!instance || !currentProjectPath) return;
        const hasValidCanvas = instance.canvasId
            ? store.canvases.some((canvas) => canvas.canvasId === instance.canvasId)
            : false;
        if (hasValidCanvas) return;
        let cancelled = false;
        const ensureCanvasBinding = async () => {
            if (useCanvasStore.getState().canvases.length === 0) {
                await useCanvasStore.getState().loadCanvasesFromDB();
                if (cancelled) return;
            }
            const latestInstance = usePlotInstanceStore.getState().instances[documentId];
            const latestCanvases = useCanvasStore.getState().canvases;
            const latestCanvasId = latestInstance?.canvasId ?? null;
            const stillValid = latestCanvasId
                ? latestCanvases.some((canvas) => canvas.canvasId === latestCanvasId)
                : false;
            if (stillValid) return;
            assignFreeCanvasOrCreateEmpty(bindCanvasToView);
        };
        void ensureCanvasBinding();
        return () => {
            cancelled = true;
        };
    }, [currentProjectPath, documentId, instance, store.canvases, bindCanvasToView]);

    return {
        instance, updateInstance, bindCanvasToView, s, activeTheme, selectedDepths, selectionColor, currentProjectPath, activeProject,
        store, nextCanvasName, engineRef, curveMetadataByWellRef, setLocalError, canvasId, activeCanvas,
    };
}
