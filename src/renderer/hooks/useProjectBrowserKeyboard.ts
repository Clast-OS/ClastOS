import { useEffect } from 'react';
import type { Well, DeleteConfirm } from '../features/project-browser/types';

interface UseProjectBrowserKeyboardProps {
  selectedNode: string | null;
  deleteConfirm: DeleteConfirm | null;
  wells: Well[];
  containerRef: React.RefObject<HTMLDivElement>;
  onDeleteRequest: (confirm: DeleteConfirm) => void;
  onClearDelete: () => void;
  onClearContextMenu: () => void;
}

export const useProjectBrowserKeyboard = ({
  selectedNode,
  deleteConfirm,
  wells,
  containerRef,
  onDeleteRequest,
  onClearDelete,
  onClearContextMenu,
}: UseProjectBrowserKeyboardProps) => {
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
            onDeleteRequest({ type: 'well', name: well.well_name, id: wellId, nodeId: selectedNode });
          }
        } else if (selectedNode.startsWith('dataset-')) {
          const dsId = selectedNode.replace('dataset-', '');
          for (const well of wells) {
            const ds = well.datasets.find((d: any) => d.id === dsId);
            if (ds) {
              e.preventDefault();
              onDeleteRequest({ type: 'dataset', name: ds.name, id: dsId, nodeId: selectedNode });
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
                const curve = ds.curves.find((c: any) => c.name === curveName);
                if (curve) {
                  e.preventDefault();
                  onDeleteRequest({
                    type: 'curve',
                    name: curveName,
                    id: curve.curve_id,
                    nodeId: selectedNode,
                  });
                }
              }
            }
          }
        }
      } else if (e.key === 'Escape') {
        onClearDelete();
        onClearContextMenu();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedNode, deleteConfirm, wells, containerRef, onDeleteRequest, onClearDelete, onClearContextMenu]);
};
