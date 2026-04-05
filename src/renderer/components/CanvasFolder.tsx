import React, { useMemo } from 'react';
import { useCanvasStore } from '../stores/canvasStore';
import { persistedCanvasIds } from '../stores/slices/canvasHelpers';
import type { Well } from '../features/project-browser/types';
import type { CanvasDocument } from '../features/canvas-engine/models';
import { CanvasFolderHeader } from './CanvasFolderHeader';
import { CanvasList } from './CanvasList';

interface CanvasFolderProps {
    well: Well;
    canvases: CanvasDocument[];
    expandedNodes: Record<string, boolean>;
    selectedNode: string | null;
    onToggleNode: (id: string) => void;
    onNodeClick: (nodeId: string) => void;
    onWellSelect: (wellId: string) => void;
    onCanvasSelect: (canvasId: string) => void;
    onViewChange: (view: string) => void;
    onContextMenu: (e: React.MouseEvent, type: string, node: any, nodeId: string) => void;
}

export const CanvasFolder: React.FC<CanvasFolderProps> = ({
    well, canvases, expandedNodes, selectedNode, onToggleNode,
    onNodeClick, onWellSelect, onCanvasSelect, onViewChange, onContextMenu,
}) => {
    const saveStatusByCanvasId = useCanvasStore((s) => s.saveStatusByCanvasId);
    const canvasFolderId = `canvas-folder-${well.well_id}`;
    const items = useMemo(
        () =>
            canvases.filter(
                (c) =>
                    persistedCanvasIds.has(c.canvasId) &&
                    c.panels?.some((p: any) => p.tracks?.some((t: any) => t.curves?.some((cv: any) => cv.wellId === well.well_id))),
            ),
        [well.well_id, canvases, saveStatusByCanvasId],
    );
    if (items.length === 0) return null;

    return (
        <div key={canvasFolderId}>
            <CanvasFolderHeader isExpanded={!!expandedNodes[canvasFolderId]} onToggle={() => onToggleNode(canvasFolderId)} />
            {expandedNodes[canvasFolderId] && <CanvasList wellId={well.well_id} canvases={items} selectedNode={selectedNode} onNodeClick={onNodeClick} onWellSelect={onWellSelect} onCanvasSelect={onCanvasSelect} onViewChange={onViewChange} onContextMenu={onContextMenu} />}
        </div>
    );
};
