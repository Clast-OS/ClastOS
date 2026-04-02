import { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../../shared/stores/projectStore';
import { useCanvasStore } from '../../stores/canvasStore';
import { useAppStore } from '../../shared/stores/appStore';
import { useProjectBrowserState } from './useProjectBrowserState';
import { useProjectBrowserInspect } from './useProjectBrowserInspect';

export const useProjectBrowser = () => {
    const { wells, refreshProjectBrowser, activeProject } = useProjectStore(
        useShallow((s) => ({
            wells: s.wells, refreshProjectBrowser: s.refreshProjectBrowser,
            activeProject: s.activeProject,
        }))
    );
    const { canvases, setActiveCanvas, setActiveWell, inspectProjectCurve, inspectProjectDataset, inspectProjectWell } = useCanvasStore(
        useShallow((s) => ({
            canvases: s.canvases, setActiveCanvas: s.setActiveCanvas,
            setActiveWell: s.setActiveWell, inspectProjectCurve: s.inspectProjectCurve,
            inspectProjectDataset: s.inspectProjectDataset, inspectProjectWell: s.inspectProjectWell,
        }))
    );
    const setCurrentView = useAppStore((s) => s.setCurrentView);
    const projectUnit = activeProject?.unit_system ?? 'm';
    const [loading, setLoading] = useState(false);

    const { expandedNodes, selectedNode, setExpandedNodes, setSelectedNode } = useProjectBrowserState(wells);

    useEffect(() => {
        if (activeProject && wells.length === 0) {
            setLoading(true);
            refreshProjectBrowser().finally(() => setLoading(false));
        }
    }, [activeProject]);

    const { curveMetaCacheRef, handleCurveInspect, handleDatasetInspect, handleWellInspect } =
        useProjectBrowserInspect({
            projectUnit, activeProject, setActiveWell, setCurrentView,
            inspectProjectCurve, inspectProjectDataset, inspectProjectWell,
        });

    return {
        wells, canvases, loading, expandedNodes, selectedNode, projectUnit,
        curveMetaCacheRef, setExpandedNodes, setSelectedNode, setActiveCanvas,
        handleCurveInspect, handleDatasetInspect, handleWellInspect,
        refreshProjectBrowser,
    };
};
