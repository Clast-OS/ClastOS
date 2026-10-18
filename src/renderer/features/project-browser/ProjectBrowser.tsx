import React, { useRef, useState, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useProjectStore } from '../../shared/stores/projectStore';
import { useCanvasStore } from '../../stores/canvasStore';
import { useAppStore } from '../../shared/stores/appStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { usePropertiesStore } from '../../stores/propertiesStore'
import { useWorkflowStore } from '../../stores/workflowStore';
import { fetchBackend } from '../../lib/fetchBackend';
import { openSavedWorkflow } from '../workflow/editor/openSavedWorkflow';
import { openSavedModelWorkflow } from '../workflow/editor/openSavedModelWorkflow';
import WellNode from './components/WellNode';
import SavedWorkflowSection from './components/SavedWorkflowSection';
import SavedModelsSection from './components/SavedModelsSection';
import ProjectContextMenu from './components/ProjectContextMenu';
import { ApplyShiftDialog } from './components/ApplyShiftDialog';
import DeleteConfirmBox from './components/DeleteConfirmBox';
import TrashSection from './components/TrashSection';
import { useProjectBrowserEffects } from './hooks/useProjectBrowserEffects';
import { useProjectBrowserInspectActions, useProjectBrowserDeleteActions, useProjectBrowserOpenActions } from './hooks/useProjectBrowserActions';
import { openWellCanvasTab } from '../../stores/wellCanvasTabs';
import { usePlotInstanceStore } from '../../stores/plotInstanceStore'
import { getActiveWorkspaceTab } from '../../components/activeWorkspaceTab'
import type { ContextMenuState, DeleteConfirm, SavedWorkflow, Well } from './types';
import type { SavedModelSummary } from '../workflow/editor/modelLibrary';

const ProjectBrowser: React.FC = () => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [loading, setLoading] = useState(false);
    const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
    const [selectedNode, setSelectedNode] = useState<string | null>(null);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [applyShiftTarget, setApplyShiftTarget] = useState<{ type: 'dataset' | 'curve'; id: string; name: string } | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirm | null>(null);
    const [formationTops, setFormationTops] = useState<Record<string, { depth: number; value: string }[]>>({});
    const [renaming, setRenaming] = useState<{ id: string; type: string; currentName: string } | null>(null);
    const [newName, setNewName] = useState('');
    const [trashRefreshKey, setTrashRefreshKey] = useState(0);

    const { wells, workflows, savedModels, refreshProjectBrowser, activeProject } = useProjectStore(useShallow((s) => ({ wells: s.wells, workflows: s.workflows, savedModels: s.savedModels, refreshProjectBrowser: s.refreshProjectBrowser, activeProject: s.activeProject })));
    const { canvases, saveStatusByCanvasId, setActiveCanvas, setActiveWell, inspectProjectCurve, inspectProjectDataset, inspectProjectWell, openWellCanvasForWell } = useCanvasStore(useShallow((s) => ({ canvases: s.canvases, saveStatusByCanvasId: s.saveStatusByCanvasId, setActiveCanvas: s.setActiveCanvas, setActiveWell: s.setActiveWell, inspectProjectCurve: s.inspectProjectCurve, inspectProjectDataset: s.inspectProjectDataset, inspectProjectWell: s.inspectProjectWell, openWellCanvasForWell: s.openWellCanvasForWell })));
    const setCurrentView = useAppStore((s) => s.setCurrentView);
    const setRightDockView = useAppStore((s) => s.setRightDockView);
    const openPlotInWorkspace = useWorkspaceStore((s) => s.openPlotInWorkspace);
    const updatePlotInWorkspace = useWorkspaceStore((s) => s.updatePlotInWorkspace);
    const propertiesCollapsed = useWorkspaceStore((s) => s.propertiesCollapsed);
    const toggleProperties = useWorkspaceStore((s) => s.toggleProperties);
    const clearContext = usePropertiesStore((s) => s.clearContext);
    const upsertWorkflow = useWorkflowStore((s) => s.upsertWorkflow);
    const setActiveWorkflow = useWorkflowStore((s) => s.setActiveWorkflow);
    const projectUnit = activeProject?.unit_system ?? 'm';

    useProjectBrowserEffects({ containerRef, activeProject, wells, workflows, expandedNodes, selectedNode, deleteConfirm, setLoading, setExpandedNodes, setContextMenu, setDeleteConfirm, refreshProjectBrowser });

    const { handleDelete } = useProjectBrowserDeleteActions(setDeleteConfirm, setSelectedNode, refreshProjectBrowser, wells);

    const handleConfirmDelete = useCallback(async (confirm: DeleteConfirm) => {
        await handleDelete(confirm);
        setTrashRefreshKey((value) => value + 1);
    }, [handleDelete]);

    const handleRename = useCallback(async () => {
        if (!renaming || !newName.trim()) return;
        try {
            const endpoint = renaming.type === 'well' ? `/projects/wells/${renaming.id}/rename`
                : renaming.type === 'dataset' ? `/projects/datasets/${renaming.id}/rename`
                : renaming.type === 'curve' ? `/projects/curves/${renaming.id}/rename`
                : `/projects/zone-datasets/${renaming.id}/rename`;
            await fetchBackend(endpoint, {
                method: 'PATCH',
                body: JSON.stringify({ new_name: newName.trim() }),
            });
            setRenaming(null);
            setNewName('');
            refreshProjectBrowser();
        } catch (e) {
            console.error('Rename failed:', e);
        }
    }, [renaming, newName, refreshProjectBrowser]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (renaming) {
            if (e.key === 'Enter') handleRename();
            else if (e.key === 'Escape') { setRenaming(null); setNewName(''); }
            return;
        }
        if (e.key === 'F2' && selectedNode && !selectedNode.startsWith('zone|')) {
            e.preventDefault();
            const parts = selectedNode.split('|');
            if (parts.length >= 2) {
                const type = parts[0];
                const id = parts[1];
                const name = parts[2];
                setRenaming({ id, type, currentName: name });
                setNewName(name);
            }
        }
    }, [renaming, selectedNode, handleRename]);
    const { handleOpenWell, handleCurveDragStart, handleDatasetDragStart, handleWellDragStart, handleCanvasDragStart, toggleNode, toggleNodeById, handleNodeClick, handleContextMenu, fetchFormationTops, canvasesForWell } = useProjectBrowserOpenActions(projectUnit, setActiveWell, openWellCanvasForWell, setCurrentView, setContextMenu, setSelectedNode, setDeleteConfirm, setExpandedNodes, setFormationTops, canvases, saveStatusByCanvasId);
    const { handleCurveInspect, handleDatasetInspect, handleWellInspect } = useProjectBrowserInspectActions(projectUnit, setActiveWell, setCurrentView, inspectProjectCurve, inspectProjectDataset, inspectProjectWell, activeProject);
    const handleOpenWorkflow = useCallback(async (workflow: SavedWorkflow) => {
        setSelectedNode(`workflow-${workflow.workflow_id}`);
        try {
            const status = await openSavedWorkflow(workflow, {
                openPlotInWorkspace,
                refreshProjectBrowser,
                setActiveWorkflow,
                setCurrentView,
                setSelectedNode,
                upsertWorkflow,
            });
            if (status === 'missing') {
                window.alert('That saved workflow could not be found. The workflow list has been refreshed.');
            }
        } catch (error) {
            window.alert(error instanceof Error ? error.message : 'Failed to open saved workflow.');
        }
    }, [openPlotInWorkspace, refreshProjectBrowser, setActiveWorkflow, setCurrentView, upsertWorkflow]);
    const handleOpenCanvas = useCallback((canvasId: string, canvasName: string) => {
        openWellCanvasTab(canvasId, canvasName);
    }, []);
    const handleOpenCoverage = useCallback((wellId: string, wellName: string) => {        clearContext();
        if (propertiesCollapsed) toggleProperties();
        setRightDockView('properties');
        setCurrentView('analysis');
        const workspace = useWorkspaceStore.getState()
        const activeTab = getActiveWorkspaceTab(workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout)
        if (activeTab?.component === 'data_coverage') {
            const current = (activeTab.config ?? {}) as { wellId?: string; wellName?: string; wellIds?: string[]; wellNames?: string[]; colorMode?: string }
            const ids = current.wellIds?.length ? current.wellIds : [current.wellId].filter((id): id is string => Boolean(id))
            const names = current.wellNames?.length ? current.wellNames : [current.wellName].filter((name): name is string => Boolean(name))
            const nextIds = ids.includes(wellId) ? ids : [...ids, wellId]
            const nextNames = ids.includes(wellId) ? names : [...names, wellName]
            const nextConfig = { ...current, wellId: nextIds[0] ?? wellId, wellName: nextNames[0] ?? wellName, wellIds: nextIds, wellNames: nextNames }
            updatePlotInWorkspace(activeTab.documentId, { config: nextConfig })
            const plotInstances = usePlotInstanceStore.getState()
            plotInstances.initInstance(activeTab.documentId, 'data_coverage', nextConfig)
            plotInstances.updateInstance(activeTab.documentId, { config: nextConfig })
            return
        }
        openPlotInWorkspace('data_coverage', { name: `Coverage · ${wellName}`, config: { wellId, wellName, wellIds: [wellId], wellNames: [wellName] } })
    }, [clearContext, openPlotInWorkspace, propertiesCollapsed, setCurrentView, setRightDockView, toggleProperties, updatePlotInWorkspace])

    const handleOpenCapillary = useCallback((wellId: string, wellName: string) => {
        clearContext();
        if (propertiesCollapsed) toggleProperties();
        setRightDockView('properties');
        setCurrentView('analysis');
        const nextConfig = { wellId, wellName };
        const workspace = useWorkspaceStore.getState();
        const activeTab = getActiveWorkspaceTab(workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout);
        if (activeTab?.component === 'capillary_pressure') {
            updatePlotInWorkspace(activeTab.documentId, { config: nextConfig });
            const plotInstances = usePlotInstanceStore.getState();
            plotInstances.initInstance(activeTab.documentId, 'capillary_pressure', nextConfig);
            plotInstances.updateInstance(activeTab.documentId, { config: nextConfig });
            return;
        }
        openPlotInWorkspace('capillary_pressure', { name: `CP · ${wellName}`, config: nextConfig });
    }, [clearContext, openPlotInWorkspace, propertiesCollapsed, setCurrentView, setRightDockView, toggleProperties, updatePlotInWorkspace])

    const workflowsExpanded = expandedNodes['workflow-folder'] ?? true;
    const savedModelsExpanded = expandedNodes['saved-models-folder'] ?? true;

    const handleOpenSavedModel = useCallback((model: SavedModelSummary) => {
        try {
            openSavedModelWorkflow(model, { openPlotInWorkspace, setCurrentView: (view) => setCurrentView(view) });
        } catch (error) {
            window.alert(error instanceof Error ? error.message : 'Failed to open saved model workflow.');
        }
    }, [openPlotInWorkspace, setCurrentView]);

    return (
        <div ref={containerRef} className="relative flex h-full w-full min-w-0 flex-col bg-base" tabIndex={0} onMouseDown={() => containerRef.current?.focus()} onKeyDown={handleKeyDown}>
            {renaming && (
                <div className="absolute left-0 right-0 top-10 mx-2 z-50 bg-surface border border-accentColor rounded-[6px] p-2 flex flex-col gap-2 shadow-2xl">
                    <span className="text-[10px] text-text-secondary">Rename to:</span>
                    <input
                        autoFocus
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') { setRenaming(null); setNewName(''); } }}
                        className="bg-base border border-borderColor rounded px-2 py-1 text-[12px] text-text-primary outline-none focus:border-accentColor"
                        placeholder="New name"
                    />
                    <div className="flex gap-2 justify-end">
                        <button onClick={() => { setRenaming(null); setNewName(''); }} className="text-[10px] text-text-muted hover:text-text-secondary">Cancel</button>
                        <button onClick={handleRename} className="text-[10px] text-accentColor hover:text-accentColor font-medium">Save</button>
                    </div>
                </div>
            )}
            <div className="px-3 py-2 flex-shrink-0"><span className="text-[10px] font-inter font-semibold uppercase text-text-muted tracking-widest">Project</span></div>
            <div className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '8px 0' }}>
                {loading
                    ? <div className="px-4 py-2 text-[10px] text-text-disabled animate-pulse">Loading...</div>                        : wells.length === 0 && workflows.length === 0 && savedModels.length === 0
                        ? <div className="px-4 py-6 text-center italic text-text-disabled text-[10px]">No wells loaded</div>
                        : <>
                            {workflows.length > 0 && <SavedWorkflowSection workflows={workflows} expanded={workflowsExpanded} selectedNode={selectedNode} onToggle={() => setExpandedNodes((value) => ({ ...value, 'workflow-folder': !workflowsExpanded }))} onOpenWorkflow={(workflow) => void handleOpenWorkflow(workflow)} onWorkflowContextMenu={(event, workflow, nodeId) => handleContextMenu(event, 'workflow', workflow, nodeId)} />}
                            {savedModels.length > 0 && <SavedModelsSection models={savedModels} expanded={savedModelsExpanded} selectedNode={selectedNode} onToggle={() => setExpandedNodes((value) => ({ ...value, 'saved-models-folder': !savedModelsExpanded }))} onOpenModel={handleOpenSavedModel} />}
                            {(wells as Well[]).map((well) => (
                                <WellNode key={well.well_id} well={well} canvases={canvasesForWell(well.well_id)} selectedNode={selectedNode} expandedNodes={expandedNodes} formationTops={formationTops} projectUnit={projectUnit} onToggleNode={toggleNode} onToggleNodeById={toggleNodeById} onNodeClick={handleNodeClick} onWellDragStart={handleWellDragStart} onWellInspect={handleWellInspect} onOpenWell={handleOpenWell} onContextMenu={handleContextMenu} onDatasetDragStart={handleDatasetDragStart} onDatasetInspect={handleDatasetInspect} onCurveDragStart={handleCurveDragStart} onCurveInspect={handleCurveInspect} onCanvasDragStart={handleCanvasDragStart} onSelectNode={setSelectedNode} fetchFormationTops={fetchFormationTops} onSetActiveWell={setActiveWell} onSetActiveCanvas={setActiveCanvas} onOpenCanvas={handleOpenCanvas} onSetCurrentView={setCurrentView} onOpenCoverage={handleOpenCoverage} onOpenCapillary={handleOpenCapillary} />
                            ))}
                        </>
                }
            </div>
            <TrashSection activeProjectId={activeProject?.project_id} refreshToken={trashRefreshKey} onRestored={refreshProjectBrowser} />
            <DeleteConfirmBox deleteConfirm={deleteConfirm} projectUnit={projectUnit} onConfirm={(c) => void handleConfirmDelete(c)} onCancel={() => setDeleteConfirm(null)} />
            <ProjectContextMenu contextMenu={contextMenu} onOpenWell={handleOpenWell} onSetDeleteConfirm={setDeleteConfirm} onClose={() => setContextMenu(null)} onRename={(id, type, name) => { setRenaming({ id, type, currentName: name }); setNewName(name); }}
            onApplyDepthShift={(type, id, name) => setApplyShiftTarget({ type, id, name })} />
            <ApplyShiftDialog open={!!applyShiftTarget} targetType={applyShiftTarget?.type ?? 'dataset'} targetId={applyShiftTarget?.id ?? ''} targetName={applyShiftTarget?.name ?? ''} onClose={() => setApplyShiftTarget(null)} />
        </div>
    );
};

export default ProjectBrowser;
