import React from 'react';
import { Eye, Trash2 } from 'lucide-react';
import type { ContextMenuState, DeleteConfirm } from '../types';

interface Props {
    contextMenu: ContextMenuState | null;
    onOpenWell: (wellId: string, wellName: string) => void;
    onSetDeleteConfirm: (confirm: DeleteConfirm) => void;
    onClose: () => void;
}

const ProjectContextMenu: React.FC<Props> = ({ contextMenu, onOpenWell, onSetDeleteConfirm, onClose }) => {
    if (!contextMenu) return null;
    const close = (confirm: DeleteConfirm) => { onClose(); onSetDeleteConfirm(confirm); };
    const { type, node, nodeId } = contextMenu;
    const items: { icon: React.ReactNode; title: string; action: () => void; danger?: boolean }[] = [];

    if (type === 'well') {
        items.push({ icon: <Eye size={14} />, title: 'Open in Viewer', action: () => onOpenWell(node.well_id, node.well_name) });
        items.push({ icon: <Trash2 size={14} />, title: 'Delete Well', danger: true, action: () => close({ type: 'well', name: node.well_name, id: node.well_id, nodeId }) });
    } else if (type === 'dataset') {
        items.push({ icon: <Trash2 size={14} />, title: 'Remove Dataset', danger: true, action: () => close({ type: 'dataset', name: node.name, id: node.id, nodeId }) });
    } else if (type === 'curve') {
        items.push({ icon: <Trash2 size={14} />, title: 'Remove Curve', danger: true, action: () => close({ type: 'curve', name: node.name, id: node.curve_id, nodeId }) });
    } else if (type === 'top') {
        items.push({ icon: <Trash2 size={14} />, title: 'Delete top', danger: true, action: () => close({ type: 'top', name: node.value, id: node.curveId, nodeId, depth: node.depth }) });
    } else if (type === 'canvas') {
        items.push({ icon: <Trash2 size={14} />, title: 'Delete Canvas', danger: true, action: () => close({ type: 'canvas', name: node.name, id: node.canvasId, nodeId }) });
    }

    return (
        <div className="fixed z-[200] bg-[#1C2128] border border-[#30363D] rounded-[6px] shadow-2xl p-1 flex flex-col gap-1" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={(e) => e.stopPropagation()}>
            {items.map((item, i) => (
                <button key={i} onClick={item.action} title={item.title} className={`w-8 h-8 flex items-center justify-center rounded-[6px] ${item.danger ? 'text-[#F85149] hover:bg-[#F8514920]' : 'text-[#C9D1D9] hover:bg-[#21262D]'}`}>
                    {item.icon}
                </button>
            ))}
        </div>
    );
};

export default ProjectContextMenu;
