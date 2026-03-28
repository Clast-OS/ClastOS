import React, { useCallback } from 'react';
import { Eye, Trash2 } from 'lucide-react';
import type { ContextMenuState } from '../features/project-browser/types';

interface ProjectBrowserContextMenuProps {
  contextMenu: ContextMenuState | null;
  onOpenWell: (wellId: string, wellName: string) => void;
  onDeleteRequest: (type: string, name: string, id: string, nodeId: string, depth?: number) => void;
  onClose: () => void;
}

export const ProjectBrowserContextMenu: React.FC<ProjectBrowserContextMenuProps> = ({
  contextMenu,
  onOpenWell,
  onDeleteRequest,
  onClose,
}) => {
  const handleAction = useCallback(() => {
    if (!contextMenu) return;
    
    const { type, node, nodeId } = contextMenu;
    
    if (type === 'well') {
      onOpenWell(node.well_id, node.well_name);
    } else if (type === 'dataset') {
      onDeleteRequest('dataset', node.name, node.id, nodeId);
    } else if (type === 'curve') {
      onDeleteRequest('curve', node.name, node.curve_id, nodeId);
    } else if (type === 'top') {
      onDeleteRequest('top', node.value, node.curveId, nodeId, node.depth);
    } else if (type === 'canvas') {
      onDeleteRequest('canvas', node.name, node.canvasId, nodeId);
    }
    onClose();
  }, [contextMenu, onOpenWell, onDeleteRequest, onClose]);

  if (!contextMenu) return null;

  const menuItems: { icon: React.ReactNode; title: string; danger?: boolean }[] = [];

  if (contextMenu.type === 'well') {
    menuItems.push(
      { icon: <Eye size={14} />, title: 'Open in Viewer' },
      { icon: <Trash2 size={14} />, title: 'Delete Well', danger: true }
    );
  } else if (contextMenu.type === 'dataset') {
    menuItems.push({ icon: <Trash2 size={14} />, title: 'Remove Dataset', danger: true });
  } else if (contextMenu.type === 'curve') {
    menuItems.push({ icon: <Trash2 size={14} />, title: 'Remove Curve', danger: true });
  } else if (contextMenu.type === 'top') {
    menuItems.push({ icon: <Trash2 size={14} />, title: 'Delete top', danger: true });
  } else if (contextMenu.type === 'canvas') {
    menuItems.push({ icon: <Trash2 size={14} />, title: 'Delete Canvas', danger: true });
  }

  return (
    <div
      className="fixed z-[200] bg-[#1C2128] border border-[#30363D] rounded-[6px] shadow-2xl p-1 flex flex-col gap-1"
      style={{ left: contextMenu.x, top: contextMenu.y }}
      onClick={(e) => e.stopPropagation()}
    >
      {menuItems.map((item, i) => (
        <button
          key={i}
          onClick={handleAction}
          title={item.title}
          className={`w-8 h-8 flex items-center justify-center rounded-[6px] ${
            item.danger ? 'text-[#F85149] hover:bg-[#F8514920]' : 'text-[#C9D1D9] hover:bg-[#21262D]'
          }`}
        >
          {item.icon}
        </button>
      ))}
    </div>
  );
};
