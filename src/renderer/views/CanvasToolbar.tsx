import React from 'react';
import CanvasTabBar from '../features/canvas-engine/CanvasTabBar';
import type { CanvasDocument } from '../features/canvas-engine/models';

interface CanvasToolbarProps {
    canvases: CanvasDocument[];
    activeCanvasId: string | null;
    saveStatusByCanvasId: Record<string, 'saving' | 'saved' | null>;
    onCreateCanvas: (templateId?: any) => void;
    onSelectCanvas: (id: string) => void;
    onRenameCanvas: (id: string, name: string) => void;
    onDeleteCanvas: (id: string) => void;
    onReorderCanvases: (sourceIndex: number, targetIndex: number) => void;
    onSaveCanvas: (id: string | null) => void;
}

export const CanvasToolbar: React.FC<CanvasToolbarProps> = ({
    canvases,
    activeCanvasId,
    saveStatusByCanvasId,
    onCreateCanvas,
    onSelectCanvas,
    onRenameCanvas,
    onDeleteCanvas,
    onReorderCanvases,
    onSaveCanvas,
}) => (
    <CanvasTabBar
        canvases={canvases}
        activeCanvasId={activeCanvasId}
        saveStatusByCanvasId={saveStatusByCanvasId}
        onCreateCanvas={onCreateCanvas}
        onSelectCanvas={onSelectCanvas}
        onRenameCanvas={onRenameCanvas}
        onDeleteCanvas={onDeleteCanvas}
        onReorderCanvases={onReorderCanvases}
        onSaveCanvas={onSaveCanvas}
    />
);
