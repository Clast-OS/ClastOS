import type { CrossplotEngine } from './CrossplotEngine';

export function makeKeyDownHandler(e: CrossplotEngine): (ev: KeyboardEvent) => void {
    return (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
            e.selectedDepths.clear(); e.renderSelection(); e.options.onSelectionChange?.([]);
            e.setTool('pan'); e.options.onToolChange?.('pan');
            e.polygonVertices = []; e.isSelecting = false; e.selectionRect.clear(); e.brushRadius = 30; return;
        }
        if (e.activeTool === 'polygon' && e.polygonVertices.length > 0 && ev.key === 'Enter') {
            if (e.polygonVertices.length >= 3) e.applyPolygon();
            e.polygonVertices = []; e.isSelecting = false; e.selectionRect.clear();
        } else if (e.activeTool === 'brush' && ['+', '=', '-', '_'].includes(ev.key)) {
            e.brushRadius = Math.max(5, Math.min(300, e.brushRadius + (ev.key === '+' || ev.key === '=' ? 2 : -2)));
            e.drawBrushCursor(e.lastPointer || { x: e.plotBounds.x + e.plotBounds.width / 2, y: e.plotBounds.y + e.plotBounds.height / 2 });
            ev.preventDefault();
        }
    };
}
