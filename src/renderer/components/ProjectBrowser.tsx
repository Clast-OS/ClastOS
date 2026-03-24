import React, { useEffect, useState, useRef } from 'react';
import { Droplet, FileText, ChevronDown, ChevronRight, Eye, Folder, Layers, Trash2 } from 'lucide-react';
import { useProjectStore } from '../stores/projectStore';
import { useCanvasStore } from '../stores/canvasStore';
import { useAppStore } from '../stores/appStore';
import { CURVE_DRAG_MIME, DATASET_DRAG_MIME, WELL_DRAG_MIME, type CurveDragPayload, type DatasetDragPayload, type WellDragPayload } from '../canvas/dragPayload';
import { fetchBackendJson } from '../lib/backendClient';

// ── Types ──────────────────────────────────────────────
interface Curve {
    curve_id: string;
    name: string;
    unit: string;
    category: string;
    point_count: number;
}

interface Dataset {
    id: string;
    name: string;
    curves: Curve[];
}

interface FormationTop {
  top_id: string;
  formation_name: string;
  top_depth_md: number;
  base_depth_md: number | null;
}

interface Well {
  well_id: string;
  well_name: string;
  datasets: Dataset[];
  formationTops?: FormationTop[];
}

interface ContextMenuState {
    x: number;
    y: number;
    type: 'well' | 'dataset' | 'curve';
    node: any;
    nodeId: string;
}

interface DeleteConfirm {
    type: 'well' | 'dataset' | 'curve';
    name: string;
    id: string;
    nodeId: string;
}

// ── Category Colors ────────────────────────────────────
const CATEGORY_COLORS: Record<string, string> = {
    'Gamma Ray': '#10B981',
    'Resistivity': '#3B82F6',
    'Density': '#F59E0B',
    'Neutron': '#8B5CF6',
    'Sonic': '#EF4444',
    'Caliper': '#94A3B8',
    'Depth': '#4B5563',
    'Other': '#64748B',
    'UNKNOWN': '#64748B',
};

const getCurveColor = (category: string): string => {
    return CATEGORY_COLORS[category] || CATEGORY_COLORS['Other'];
};

const ProjectBrowser: React.FC = () => {
    const { wells, refreshProjectBrowser, activeProject } = useProjectStore();
    const { canvases, setActiveCanvas, setActiveWell, inspectProjectCurve, inspectProjectDataset, inspectProjectWell } = useCanvasStore();
    const { setCurrentView } = useAppStore();
    const [loading, setLoading] = useState(false);
    const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
    const [selectedNode, setSelectedNode] = useState<string | null>(null);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirm | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const curveMetaCacheRef = useRef<Record<string, any[]>>({});

    useEffect(() => {
        if (activeProject && wells.length === 0) {
            setLoading(true);
            refreshProjectBrowser().finally(() => setLoading(false));
        }
    }, [activeProject]);

    useEffect(() => {
        if (wells.length > 0 && Object.keys(expandedNodes).length === 0) {
            const initial: Record<string, boolean> = {};
            wells.forEach((well: Well) => {
                initial[`well-${well.well_id}`] = true;
                well.datasets.forEach((ds: Dataset) => {
                    initial[`dataset-${ds.id}`] = true;
                });
                initial[`canvas-folder-${well.well_id}`] = true;
            });
            setExpandedNodes(initial);
        }
    }, [wells]);

    useEffect(() => {
        const handleClick = () => setContextMenu(null);
        document.addEventListener('click', handleClick);
        return () => document.removeEventListener('click', handleClick);
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!containerRef.current || !containerRef.current.contains(document.activeElement)) {
                return;
            }
            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (!selectedNode || deleteConfirm) return;
                if ((e.target as HTMLElement).tagName === 'INPUT') return;

                if (selectedNode.startsWith('well-')) {
                    const wellId = selectedNode.replace('well-', '');
                    const well = wells.find((w: Well) => w.well_id === wellId);
                    if (well) {
                        e.preventDefault();
                        setDeleteConfirm({ type: 'well', name: well.well_name, id: wellId, nodeId: selectedNode });
                    }
                } else if (selectedNode.startsWith('dataset-')) {
                    const dsId = selectedNode.replace('dataset-', '');
                    for (const well of wells) {
                        const ds = well.datasets.find((d: Dataset) => d.id === dsId);
                        if (ds) {
                            e.preventDefault();
                            setDeleteConfirm({ type: 'dataset', name: ds.name, id: dsId, nodeId: selectedNode });
                            break;
                        }
                    }
                } else if (selectedNode.startsWith('curve-')) {
                    const parts = selectedNode.split('-');
                    const dsId = parts[1];
                    const curveName = parts.slice(2).join('-');
                    for (const well of wells) {
                        for (const ds of well.datasets) {
                            if (ds.id === dsId) {
                                const curve = ds.curves.find((c: Curve) => c.name === curveName);
                                if (curve) {
                                    e.preventDefault();
                                    setDeleteConfirm({ type: 'curve', name: curveName, id: curve.curve_id, nodeId: selectedNode });
                                }
                            }
                        }
                    }
                }
            } else if (e.key === 'Escape') {
                setDeleteConfirm(null);
                setContextMenu(null);
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [selectedNode, deleteConfirm, wells]);

    const handleDelete = async (confirm: DeleteConfirm) => {
        try {
            const port = await window.electronAPI.getBackendPort();
            let url = '';
            if (confirm.type === 'well') url = `http://127.0.0.1:${port}/projects/wells/${confirm.id}`;
            else if (confirm.type === 'dataset') url = `http://127.0.0.1:${port}/projects/datasets/${confirm.id}`;
            else if (confirm.type === 'curve') url = `http://127.0.0.1:${port}/projects/curves/${confirm.id}`;

            const res = await fetch(url, { method: 'DELETE' });
            if (res.ok) {
                setDeleteConfirm(null);
                setSelectedNode(null);
                refreshProjectBrowser();
            }
        } catch (err) {
            console.error('Delete error:', err);
        }
    };

    const handleOpenWell = async (wellId: string, wellName: string) => {
        setActiveWell(wellId, wellName);
        await useCanvasStore.getState().openWellCanvasForWell(wellId, wellName);
        setCurrentView('wellCanvas');
        setContextMenu(null);
    };

    const handleCurveDragStart = (
        event: React.DragEvent<HTMLDivElement>,
        well: Well,
        curve: Curve
    ) => {
        setCurrentView('wellCanvas');

        const payload: CurveDragPayload = {
            curveId: curve.curve_id,
            curveName: curve.name,
            unit: curve.unit,
            wellId: well.well_id,
            wellName: well.well_name,
        };

        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(CURVE_DRAG_MIME, JSON.stringify(payload));
        event.dataTransfer.setData('text/plain', curve.name);
    };

    const handleDatasetDragStart = (
        event: React.DragEvent<HTMLDivElement>,
        well: Well,
        dataset: Dataset,
    ) => {
        const payload: DatasetDragPayload = {
            datasetId: dataset.id,
            datasetName: dataset.name,
            wellId: well.well_id,
            wellName: well.well_name,
        };

        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(DATASET_DRAG_MIME, JSON.stringify(payload));
        event.dataTransfer.setData('text/plain', dataset.name);
    };

    const handleWellDragStart = (
        event: React.DragEvent<HTMLDivElement>,
        well: Well,
    ) => {
        const payload: WellDragPayload = {
            wellId: well.well_id,
            wellName: well.well_name,
        };

        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(WELL_DRAG_MIME, JSON.stringify(payload));
        event.dataTransfer.setData('text/plain', well.well_name);
    };

    const toggleNode = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setExpandedNodes(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const toggleNodeById = (id: string) => {
        setExpandedNodes(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const handleNodeClick = (id: string) => {
        setSelectedNode(id);
        setDeleteConfirm(null);
    };

    const handleCurveInspect = (curve: Curve, dataset: Dataset, well: Well, nodeId: string) => {
        handleNodeClick(nodeId);
        setActiveWell(well.well_id, well.well_name);
        const cachedCurves = curveMetaCacheRef.current[well.well_id];
        const cachedMeta = cachedCurves?.find((item) => item.curve_id === curve.curve_id);
        if (cachedMeta) {
            inspectProjectCurve({
                curveId: curve.curve_id,
                curveName: curve.name,
                unit: curve.unit,
                wellId: well.well_id,
                wellName: well.well_name,
                datasetName: dataset.name,
                pointCount: cachedMeta.point_count ?? curve.point_count,
                depthFrom: cachedMeta.depth_from,
                depthTo: cachedMeta.depth_to,
                minValue: cachedMeta.min_value,
                maxValue: cachedMeta.max_value,
                meanValue: cachedMeta.mean_value,
                statsLoading: false,
                category: curve.category,
            });
        } else {
            inspectProjectCurve({
                curveId: curve.curve_id,
                curveName: curve.name,
                unit: curve.unit,
                wellId: well.well_id,
                wellName: well.well_name,
                datasetName: dataset.name,
                pointCount: curve.point_count,
                depthFrom: undefined,
                depthTo: undefined,
                minValue: undefined,
                maxValue: undefined,
                meanValue: undefined,
                statsLoading: true,
                category: curve.category,
            });
        }
        setCurrentView('wellCanvas');

        (async () => {
            try {
                if (!curveMetaCacheRef.current[well.well_id]) {
                    const curves = await fetchBackendJson<any[]>(`/curves?well_id=${well.well_id}`);
                    curveMetaCacheRef.current[well.well_id] = curves;
                }
                const curveMeta = curveMetaCacheRef.current[well.well_id]?.find((item) => item.curve_id === curve.curve_id);
                if (curveMeta) {
                    inspectProjectCurve({
                        curveId: curve.curve_id,
                        curveName: curve.name,
                        unit: curve.unit,
                        wellId: well.well_id,
                        wellName: well.well_name,
                        datasetName: dataset.name,
                        pointCount: curveMeta.point_count ?? curve.point_count,
                        depthFrom: curveMeta.depth_from,
                        depthTo: curveMeta.depth_to,
                        minValue: curveMeta.min_value,
                        maxValue: curveMeta.max_value,
                        meanValue: curveMeta.mean_value,
                        statsLoading: false,
                        category: curve.category,
                    });
                }
            } catch (err) {
                // Ignore metadata fetch errors for inspector.
            }
        })();
    };

    const canvasesForWell = (wellId: string) => canvases.filter((canvas) =>
        canvas.panels.some((panel) =>
            panel.tracks.some((track) => track.curves.some((curve) => curve.wellId === wellId)),
        ),
    );

    const handleDatasetInspect = (dataset: Dataset, well: Well, nodeId: string) => {
        handleNodeClick(nodeId);
        setActiveWell(well.well_id, well.well_name);
        inspectProjectDataset({
            datasetId: dataset.id,
            datasetName: dataset.name,
            wellId: well.well_id,
            wellName: well.well_name,
            curveCount: dataset.curves.length,
        });
        setCurrentView('wellCanvas');
    };

    const handleWellInspect = (well: Well, nodeId: string) => {
        handleNodeClick(nodeId);
        setActiveWell(well.well_id, well.well_name);
        const datasetCount = well.datasets.length;
        const curveCount = well.datasets.reduce((total, ds) => total + ds.curves.length, 0);
        inspectProjectWell({
            wellId: well.well_id,
            wellName: well.well_name,
            datasetCount,
            curveCount,
            unitSystem: activeProject?.unit_system,
        });
        setCurrentView('wellCanvas');
    };

    const handleContextMenu = (e: React.MouseEvent, type: 'well' | 'dataset' | 'curve', node: any, nodeId: string) => {
        e.preventDefault();
        e.stopPropagation();
        setSelectedNode(nodeId);
        setContextMenu({ x: e.clientX, y: e.clientY, type, node, nodeId });
    };

    const renderCurve = (curve: Curve, dataset: Dataset, well: Well) => {
        const id = `curve-${dataset.id}-${curve.name}`;
        const isSelected = selectedNode === id;
        const isDepth = curve.name.toUpperCase() === 'DEPT' || curve.name.toUpperCase() === 'DEPTH';
        const color = getCurveColor(curve.category);

        return (
            <div
                key={id}
                draggable={!isDepth}
                onDragStart={(event) => handleCurveDragStart(event, well, curve)}
                onClick={() => handleCurveInspect(curve, dataset, well, id)}
                onContextMenu={(e) => handleContextMenu(e, 'curve', curve, id)}
                className={`flex items-center h-[28px] select-none group transition-colors ${isDepth ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'} ${isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
                style={{ paddingLeft: '40px', paddingRight: '8px' }}
            >
                {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-[#3B82F6]" />}
                <div className="w-2 h-2 rounded-full mr-2 flex-shrink-0" style={{ backgroundColor: isDepth ? 'transparent' : color, border: isDepth ? `1px solid ${color}` : 'none' }} />
                <span className={`font-jetbrains text-[11px] truncate ${isDepth ? 'text-[#4B5563]' : 'text-[#C9D1D9]'}`}>{curve.name}</span>
                <span className="ml-auto pl-2 font-jetbrains text-[10px] text-[#4B5563] opacity-0 group-hover:opacity-100 transition-opacity">{curve.unit}</span>
            </div>
        );
    };

    const renderDataset = (dataset: Dataset, well: Well) => {
        const id = `dataset-${dataset.id}`;
        const isExpanded = expandedNodes[id];
        const isSelected = selectedNode === id;

        return (
            <div key={id}>
                <div
                    draggable
                    onDragStart={(event) => handleDatasetDragStart(event, well, dataset)}
                    onClick={() => handleDatasetInspect(dataset, well, id)}
                    onContextMenu={(e) => handleContextMenu(e, 'dataset', dataset, id)}
                    className={`flex items-center h-[28px] cursor-pointer select-none transition-colors ${isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
                    style={{ paddingLeft: '16px', paddingRight: '8px' }}
                >
                    {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-[#3B82F6]" />}
                    <div onClick={(e) => toggleNode(id, e)} className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer">
                        {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                    </div>
                    <FileText size={14} className="text-[#64748B] mr-2 flex-shrink-0" />
                    <span className="text-[11px] text-[#94A3B8] font-inter truncate">{dataset.name}</span>
                </div>
                {isExpanded && dataset.curves.map((curve) => renderCurve(curve, dataset, well))}
            </div>
        );
    };

    const renderCanvasFolder = (well: Well) => {
        const canvasFolderId = `canvas-folder-${well.well_id}`;
        const isExpanded = expandedNodes[canvasFolderId];
        const items = canvasesForWell(well.well_id);
        if (items.length === 0) {
            return null;
        }

        return (
            <div key={canvasFolderId}>
                <div
                    onClick={() => toggleNodeById(canvasFolderId)}
                    className="flex items-center h-[26px] select-none cursor-pointer transition-colors hover:bg-[#161B22]"
                    style={{ paddingLeft: '16px', paddingRight: '8px' }}
                >
                    <div className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer">
                        {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                    </div>
                    <Folder size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
                    <span className="text-[11px] text-[#94A3B8] font-inter truncate">Canvases</span>
                </div>
                {isExpanded && items.map((canvas) => {
                    const nodeId = `canvas-${canvas.canvasId}`;
                    const isSelected = selectedNode === nodeId;
                    return (
                        <div
                            key={nodeId}
                            onClick={() => {
                                handleNodeClick(nodeId);
                                setActiveWell(well.well_id, well.well_name);
                                setActiveCanvas(canvas.canvasId);
                                setCurrentView('wellCanvas');
                            }}
                            className={`flex items-center h-[26px] select-none cursor-pointer transition-colors ${isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
                            style={{ paddingLeft: '40px', paddingRight: '8px' }}
                        >
                            {isSelected && <div className="absolute left-0 w-[2px] h-[26px] bg-[#3B82F6]" />}
                            <Layers size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
                            <span className="text-[11px] text-[#C9D1D9] font-inter truncate">{canvas.name}</span>
                        </div>
                    );
                })}
            </div>
        );
    };

    const renderFormationTops = (well: Well) => {
    const topsFolderId = `formation-tops-${well.well_id}`;
    const isExpanded = expandedNodes[topsFolderId];
    const tops = well.formationTops || [];
    if (tops.length === 0) return null;

    return (
      <div key={topsFolderId}>
        <div
          onClick={() => toggleNodeById(topsFolderId)}
          className="flex items-center h-[26px] select-none cursor-pointer transition-colors hover:bg-[#161B22]"
          style={{ paddingLeft: '16px', paddingRight: '8px' }}
        >
          <div className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer">
            {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
          </div>
          <Folder size={12} className="text-[#64748B] mr-2 flex-shrink-0" />
          <span className="text-[11px] text-[#94A3B8] font-inter truncate">Formation Tops</span>
        </div>
        {isExpanded && tops.map((top) => {
          const nodeId = `top-${top.top_id}`;
          const isSelected = selectedNode === nodeId;
          return (
            <div
              key={nodeId}
              onClick={() => handleNodeClick(nodeId)}
              className={`flex items-center h-[26px] select-none cursor-pointer transition-colors ${isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
              style={{ paddingLeft: '40px', paddingRight: '8px' }}
            >
              {isSelected && <div className="absolute left-0 w-[2px] h-[26px] bg-[#3B82F6]" />}
              <span className="text-[11px] text-[#C9D1D9] font-inter truncate">{top.formation_name} {top.top_depth_md}m</span>
            </div>
          );
        })}
      </div>
    );
  };

  const renderWell = (well: Well) => {
        const id = `well-${well.well_id}`;
        const isExpanded = expandedNodes[id];
        const isSelected = selectedNode === id;

        return (
            <div key={id}>
                <div
                    draggable
                    onDragStart={(event) => handleWellDragStart(event, well)}
                    onClick={() => handleWellInspect(well, id)}
                    onDoubleClick={() => handleOpenWell(well.well_id, well.well_name)}
                    onContextMenu={(e) => handleContextMenu(e, 'well', well, id)}
                    className={`flex items-center h-[28px] cursor-pointer select-none transition-colors ${isSelected ? 'bg-[#1E2530]' : 'hover:bg-[#161B22]'}`}
                    style={{ paddingLeft: '4px', paddingRight: '8px' }}
                >
                    {isSelected && <div className="absolute left-0 w-[2px] h-[28px] bg-[#3B82F6]" />}
                    <div onClick={(e) => toggleNode(id, e)} className="mr-1 text-[#4B5563] hover:text-[#94A3B8] cursor-pointer">
                        {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                    </div>
                    <Droplet size={14} className="text-[#3B82F6] mr-2 flex-shrink-0" />
                    <span className="text-[12px] text-[#F0F4F8] font-inter font-medium truncate">{well.well_name}</span>
                </div>
      {isExpanded && renderCanvasFolder(well)}
      {isExpanded && well.datasets.map((dataset) => renderDataset(dataset, well))}
      {isExpanded && renderFormationTops(well)}
            </div>
        );
    };

    const renderContextMenu = () => {
        if (!contextMenu) return null;
        const menuItems: { icon: React.ReactNode; title: string; action: () => void; danger?: boolean }[] = [];
        if (contextMenu.type === 'well') {
            menuItems.push({
                icon: <Eye size={14} />,
                title: 'Open in Viewer',
                action: () => handleOpenWell(contextMenu.node.well_id, contextMenu.node.well_name),
            });
            menuItems.push({
                icon: <Trash2 size={14} />,
                title: 'Delete Well',
                danger: true,
                action: () => { setContextMenu(null); setDeleteConfirm({ type: 'well', name: contextMenu.node.well_name, id: contextMenu.node.well_id, nodeId: contextMenu.nodeId }); },
            });
        } else if (contextMenu.type === 'dataset') {
            menuItems.push({
                icon: <Trash2 size={14} />,
                title: 'Remove Dataset',
                danger: true,
                action: () => { setContextMenu(null); setDeleteConfirm({ type: 'dataset', name: contextMenu.node.name, id: contextMenu.node.id, nodeId: contextMenu.nodeId }); },
            });
        } else if (contextMenu.type === 'curve') {
            menuItems.push({
                icon: <Trash2 size={14} />,
                title: 'Remove Curve',
                danger: true,
                action: () => { setContextMenu(null); setDeleteConfirm({ type: 'curve', name: contextMenu.node.name, id: contextMenu.node.curve_id, nodeId: contextMenu.nodeId }); },
            });
        }

        return (
            <div className="fixed z-[200] bg-[#1C2128] border border-[#30363D] rounded-[6px] shadow-2xl p-1 flex flex-col gap-1" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={(e) => e.stopPropagation()}>
                {menuItems.map((item, i) => (
                    <button
                        key={i}
                        onClick={item.action}
                        title={item.title}
                        className={`w-8 h-8 flex items-center justify-center rounded-[6px] ${item.danger ? 'text-[#F85149] hover:bg-[#F8514920]' : 'text-[#C9D1D9] hover:bg-[#21262D]'}`}
                    >
                        {item.icon}
                    </button>
                ))}
            </div>
        );
    };

    const renderDeleteConfirm = () => {
        if (!deleteConfirm) return null;
        return (
            <div className="mx-2 my-1 p-3 bg-[#1C2128] border border-[#F8514940] rounded-md">
                <p className="text-[11px] text-[#C9D1D9] font-inter mb-2">Remove <span className="font-semibold text-white">{deleteConfirm.name}</span>?</p>
                <div className="flex gap-2">
                    <button onClick={() => handleDelete(deleteConfirm)} className="px-3 py-1 bg-[#DA3633] text-white text-[11px] rounded">Remove</button>
                    <button onClick={() => setDeleteConfirm(null)} className="px-3 py-1 bg-[#21262D] text-[#C9D1D9] text-[11px] rounded border border-[#30363D]">Cancel</button>
                </div>
            </div>
        );
    };

    return (
        <div
            ref={containerRef}
            className="flex flex-col h-full w-[240px] bg-[#0D1117] border-r border-[#1E2530] relative"
            tabIndex={0}
            onMouseDown={() => containerRef.current?.focus()}
        >
            <div className="px-3 py-2 flex-shrink-0"><span className="text-[10px] font-inter font-semibold uppercase text-[#64748B] tracking-widest">Project</span></div>
            <div className="flex-1 overflow-y-auto custom-scrollbar" style={{ padding: '8px 0' }}>
                {loading ? <div className="px-4 py-2 text-[10px] text-[#4B5563] animate-pulse">Loading...</div> : wells.length === 0 ? <div className="px-4 py-6 text-center italic text-[#4B5563] text-[10px]">No wells loaded</div> : wells.map(renderWell)}
            </div>
            {renderDeleteConfirm()}
            {renderContextMenu()}
        </div>
    );
};

export default ProjectBrowser;
