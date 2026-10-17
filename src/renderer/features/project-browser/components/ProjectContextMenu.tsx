import React from 'react';
import { Eye, Trash2, Upload, Pencil, ArrowRightLeft } from 'lucide-react';
import type { ContextMenuState, DeleteConfirm } from '../types';
import type { Well, Dataset, Curve, ZoneNode, SavedWorkflow } from '../types';
import { useImportWizardStore } from '../../import-wizard';

interface TopNode { value: string; curveId: string; depth: number; }
interface CanvasNode { name: string; canvasId: string; }

interface Props {
    contextMenu: ContextMenuState | null;
    onOpenWell: (wellId: string, wellName: string) => void;
    onSetDeleteConfirm: (confirm: DeleteConfirm) => void;
    onClose: () => void;
    onRename?: (id: string, type: string, currentName: string) => void;
    onApplyDepthShift?: (type: 'dataset' | 'curve', id: string, name: string) => void;
}

const ProjectContextMenu: React.FC<Props> = ({ contextMenu, onOpenWell, onSetDeleteConfirm, onClose, onRename, onApplyDepthShift }) => {
    const openImportWizard = useImportWizardStore((s) => s.open);
    const setSelectedWell = useImportWizardStore((s) => s.setSelectedWell);

    if (!contextMenu) return null;
    const close = (confirm: DeleteConfirm) => { onClose(); onSetDeleteConfirm(confirm); };
    const { type, node, nodeId } = contextMenu;
    const items: { icon: React.ReactNode; title: string; action: () => void; danger?: boolean }[] = [];

    if (type === 'well') {
        const wellNode = node as Well;
        items.push({ icon: <Pencil size={14} />, title: 'Rename (F2)', action: () => { onClose(); onRename?.(wellNode.well_id, 'well', wellNode.well_name); } });
        items.push({ icon: <Eye size={14} />, title: 'Open in Viewer', action: () => onOpenWell(wellNode.well_id, wellNode.well_name) });
        items.push({
            icon: <Upload size={14} />,
            title: 'Import dataset into this well',
            action: () => {
                setSelectedWell(wellNode.well_id);
                openImportWizard();
                onClose();
            },
        });
        items.push({ icon: <Trash2 size={14} />, title: 'Delete Well', danger: true, action: () => close({ type: 'well', name: wellNode.well_name, id: wellNode.well_id, nodeId }) });
    } else if (type === 'dataset') {
        const datasetNode = node as Dataset;
        items.push({ icon: <Pencil size={14} />, title: 'Rename (F2)', action: () => { onClose(); onRename?.(datasetNode.id, 'dataset', datasetNode.name); } });
        items.push({ icon: <ArrowRightLeft size={14} />, title: 'Apply depth shift', action: () => { onClose(); onApplyDepthShift?.('dataset', datasetNode.id, datasetNode.name); } });
        items.push({ icon: <Trash2 size={14} />, title: 'Remove Dataset', danger: true, action: () => close({ type: 'dataset', name: datasetNode.name, id: datasetNode.id, nodeId }) });
    } else if (type === 'curve') {
        const curveNode = node as Curve;
        items.push({ icon: <Pencil size={14} />, title: 'Rename (F2)', action: () => { onClose(); onRename?.(curveNode.curve_id, 'curve', curveNode.name); } });
        items.push({ icon: <ArrowRightLeft size={14} />, title: 'Apply depth shift', action: () => { onClose(); onApplyDepthShift?.('curve', curveNode.curve_id, curveNode.name); } });
        items.push({ icon: <Trash2 size={14} />, title: 'Remove Curve', danger: true, action: () => close({ type: 'curve', name: curveNode.name, id: curveNode.curve_id, nodeId }) });
    } else if (type === 'top') {
        const topNode = node as unknown as TopNode;
        items.push({ icon: <Trash2 size={14} />, title: 'Delete top', danger: true, action: () => close({ type: 'top', name: topNode.value, id: topNode.curveId, nodeId, depth: topNode.depth }) });
    } else if (type === 'canvas') {
        const canvasNode = node as CanvasNode;
        items.push({ icon: <Trash2 size={14} />, title: 'Delete Canvas', danger: true, action: () => close({ type: 'canvas', name: canvasNode.name, id: canvasNode.canvasId, nodeId }) });
    } else if (type === 'zone') {
        const zoneNode = node as ZoneNode;
        items.push({
            icon: <Trash2 size={14} />,
            title: 'Remove Zone',
            danger: true,
            action: () => close({
                type: 'zone',
                name: zoneNode.name,
                id: zoneNode.id,
                nodeId,
                datasetId: zoneNode.datasetId,
                topMd: zoneNode.top_md,
                baseMd: zoneNode.base_md,
            }),
        });
    } else if (type === 'shifttable') {
        const stNode = node as { name: string; id: string };
        items.push({ icon: <Trash2 size={14} />, title: 'Delete shift table', danger: true, action: () => close({ type: 'shifttable' as any, name: stNode.name, id: stNode.id, nodeId }) });
    } else if (type === 'workflow') {
        const workflowNode = node as SavedWorkflow;
        items.push({
            icon: <Trash2 size={14} />,
            title: 'Delete Workflow',
            danger: true,
            action: () => close({ type: 'workflow', name: workflowNode.name, id: workflowNode.workflow_id, nodeId }),
        });
    }

    return (
        <div className="fixed z-[200] bg-surface border border-borderColor rounded-[6px] shadow-2xl p-1 flex flex-col gap-1" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={(e) => e.stopPropagation()}>
            {items.map((item, i) => (
                <button key={i} onClick={item.action} title={item.title} className={`w-8 h-8 flex items-center justify-center rounded-[6px] ${item.danger ? 'text-[#F85149] hover:bg-[#F8514920]' : 'text-[#C9D1D9] hover:bg-elevated'}`}>
                    {item.icon}
                </button>
            ))}
        </div>
    );
};

export default ProjectContextMenu;
