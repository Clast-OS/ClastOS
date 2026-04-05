import React, { useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../../shared/stores/projectStore';
import { useCanvasStore } from '../../stores/canvasStore';
import { useAppStore } from '../../shared/stores/appStore';
import WellNode from './components/WellNode';
import ProjectContextMenu from './components/ProjectContextMenu';
import DeleteConfirmBox from './components/DeleteConfirmBox';
import { useProjectBrowserEffects } from './hooks/useProjectBrowserEffects';
import { useProjectBrowserInspectActions, useProjectBrowserDeleteActions, useProjectBrowserOpenActions } from './hooks/useProjectBrowserActions';
import type { ContextMenuState, DeleteConfirm, Well } from './types';

const ProjectBrowser: React.FC = () => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [loading, setLoading] = useState(false);
    const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
    const [selectedNode, setSelectedNode] = useState<string | null>(null);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirm | null>(null);
    const [formationTops, setFormationTops] = useState<Record<string, { depth: number; value: string }[]>>({});

    const { wells, refreshProjectBrowser, activeProject } = useProjectStore(useShallow((s) => ({ wells: s.wells, refreshProjectBrowser: s.refreshProjectBrowser, activeProject: s.activeProject })));
    const { canvases, saveStatusByCanvasId, setActiveCanvas, setActiveWell, inspectProjectCurve, inspectProjectDataset, inspectProjectWell, openWellCanvasForWell } = useCanvasStore(useShallow((s) => ({ canvases: s.canvases, saveStatusByCanvasId: s.saveStatusByCanvasId, setActiveCanvas: s.setActiveCanvas, setActiveWell: s.setActiveWell, inspectProjectCurve: s.inspectProjectCurve, inspectProjectDataset: s.inspectProjectDataset, inspectProjectWell: s.inspectProjectWell, openWellCanvasForWell: s.openWellCanvasForWell })));
    const setCurrentView = useAppStore((s) => s.setCurrentView);
    const projectUnit = activeProject?.unit_system ?? 'm';

    useProjectBrowserEffects({ containerRef, activeProject, wells, expandedNodes, selectedNode, deleteConfirm, setLoading, setExpandedNodes, setContextMenu, setDeleteConfirm, refreshProjectBrowser });

    const { handleDelete } = useProjectBrowserDeleteActions(setDeleteConfirm, setSelectedNode, refreshProjectBrowser);
    const { handleOpenWell, handleCurveDragStart, handleDatasetDragStart, handleWellDragStart, handleCanvasDragStart, toggleNode, toggleNodeById, handleNodeClick, handleContextMenu, fetchFormationTops, canvasesForWell } = useProjectBrowserOpenActions(projectUnit, setActiveWell, openWellCanvasForWell, setCurrentView, setContextMenu, setSelectedNode, setDeleteConfirm, setExpandedNodes, setFormationTops, canvases, saveStatusByCanvasId);
    const { handleCurveInspect, handleDatasetInspect, handleWellInspect } = useProjectBrowserInspectActions(projectUnit, setActiveWell, setCurrentView, inspectProjectCurve, inspectProjectDataset, inspectProjectWell, activeProject);

    return (
        <div ref={containerRef} className="flex flex-col h-full w-[240px] bg-[#0D1117] border-r border-[#1E2530] relative" tabIndex={0} onMouseDown={() => containerRef.current?.focus()}>
            <div className="px-3 py-2 flex-shrink-0"><span className="text-[10px] font-inter font-semibold uppercase text-[#64748B] tracking-widest">Project</span></div>
            <div className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '8px 0' }}>
                {loading
                    ? <div className="px-4 py-2 text-[10px] text-[#4B5563] animate-pulse">Loading...</div>
                    : wells.length === 0
                        ? <div className="px-4 py-6 text-center italic text-[#4B5563] text-[10px]">No wells loaded</div>
                        : (wells as Well[]).map((well) => (
                            <WellNode key={well.well_id} well={well} canvases={canvasesForWell(well.well_id)} selectedNode={selectedNode} expandedNodes={expandedNodes} formationTops={formationTops} projectUnit={projectUnit} onToggleNode={toggleNode} onToggleNodeById={toggleNodeById} onNodeClick={handleNodeClick} onWellDragStart={handleWellDragStart} onWellInspect={handleWellInspect} onOpenWell={handleOpenWell} onContextMenu={handleContextMenu} onDatasetDragStart={handleDatasetDragStart} onDatasetInspect={handleDatasetInspect} onCurveDragStart={handleCurveDragStart} onCurveInspect={handleCurveInspect} onCanvasDragStart={handleCanvasDragStart} onSelectNode={setSelectedNode} fetchFormationTops={fetchFormationTops} onSetActiveWell={setActiveWell} onSetActiveCanvas={setActiveCanvas} onSetCurrentView={setCurrentView} />
                        ))
                }
            </div>
            <DeleteConfirmBox deleteConfirm={deleteConfirm} projectUnit={projectUnit} onConfirm={(c) => void handleDelete(c)} onCancel={() => setDeleteConfirm(null)} />
            <ProjectContextMenu contextMenu={contextMenu} onOpenWell={handleOpenWell} onSetDeleteConfirm={setDeleteConfirm} onClose={() => setContextMenu(null)} />
        </div>
    );
};

export default ProjectBrowser;
