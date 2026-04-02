import { drawSelectionRect } from './crossplotPreviewRenderer';
import { findNearestPoint } from './crossplotSpatialIndex';
import type { CrossplotEngine } from './CrossplotEngine';

export function onEnginePointerDown(e: CrossplotEngine, ev: MouseEvent): void {
    const p = e.getPos(ev); e.lastPointer = p;
    if (e.activeTool === 'pan' && !ev.shiftKey) { e.isPanning = true; (e.app.view as HTMLCanvasElement).style.cursor = 'grabbing'; return; }
    e.isSelecting = true;
    if (e.activeTool === 'box' || (e.activeTool === 'pan' && ev.shiftKey)) { e.selectionStart = p; e.selectionRect.clear(); }
    else if (e.activeTool === 'brush') { e.applyBrush(p); e.drawBrushCursor(p); }
    else if (e.activeTool === 'polygon') {
        if (e.polygonVertices.length >= 3 && Math.hypot(p.x - e.polygonVertices[0].x, p.y - e.polygonVertices[0].y) < 15) {
            e.applyPolygon(); e.polygonVertices = []; e.isSelecting = false; e.selectionRect.clear(); return;
        }
        e.polygonVertices.push(p); e.drawPolygonPreview();
    } else if (e.activeTool === 'lasso') { e.polygonVertices = [p]; e.selectionRect.clear(); }
}

export function onEnginePointerUp(e: CrossplotEngine, ev: MouseEvent): void {
    const p = e.getPos(ev);
    if (e.isSelecting) {
        if ((e.activeTool === 'box' || e.activeTool === 'pan') && e.selectionStart) { e.applyBox(e.selectionStart, p); e.selectionRect.clear(); }
        else if (e.activeTool === 'lasso') { e.applyPolygon(); e.selectionRect.clear(); e.polygonVertices = []; }
    }
    e.isSelecting = false; e.isPanning = false; e.setTool(e.activeTool);
}

export function onEnginePointerMove(e: CrossplotEngine, ev: MouseEvent): void {
    if (!e.viewport) return;
    const p = e.getPos(ev);
    if (e.isPanning && e.lastPointer) { e.engPan(p.x - e.lastPointer.x, p.y - e.lastPointer.y); e.lastPointer = p; return; }
    e.lastPointer = p;
    if (e.isSelecting) {
        if ((e.activeTool === 'box' || e.activeTool === 'pan') && e.selectionStart) drawSelectionRect(e.selectionRect, e.selectionStart, p);
        else if (e.activeTool === 'brush') { e.applyBrush(p); e.drawBrushCursor(p); }
        else if (e.activeTool === 'lasso') { e.polygonVertices.push(p); e.drawPolygonPreview(); }
        return;
    }
    const nearest = findNearestPoint(p, e.gridBuckets, e.pointPositions);
    if (nearest === null) { if (e.hoverIndex !== null) { e.hoverIndex = null; e.options.onHoverOut?.(); } }
    else if (e.hoverIndex !== nearest) { e.hoverIndex = nearest; e.options.onHover?.(e.points[nearest], e.pointPositions[nearest]); }
    if (e.activeTool === 'brush') e.drawBrushCursor(p);
    else if (e.activeTool === 'polygon' && e.polygonVertices.length > 0) e.drawPolygonPreview(p);
}

export function onEnginePointerLeave(e: CrossplotEngine): void {
    e.hoverIndex = null; e.isPanning = false; e.isSelecting = false; e.lastPointer = null;
    (e.app.view as HTMLCanvasElement).style.cursor = 'grab'; e.options.onHoverOut?.();
}

export function onEnginePointerWheel(e: CrossplotEngine, ev: WheelEvent): void {
    if (!e.viewport) return; ev.preventDefault();
    const p = e.getPos(ev);
    if (ev.shiftKey && e.activeTool === 'brush') {
        e.brushRadius = Math.max(5, Math.min(300, e.brushRadius + ((ev.deltaY || ev.deltaX) > 0 ? -2 : 2)));
        e.lastPointer = e.lastPointer || p; e.drawBrushCursor(e.lastPointer); ev.stopPropagation(); return;
    }
    e.engZoom(ev.deltaY > 0 ? 1.15 : 0.87, p.x, p.y);
}

export function onEnginePointerDblClick(e: CrossplotEngine): void {
    if (e.activeTool === 'polygon' && e.polygonVertices.length >= 3) { e.applyPolygon(); e.polygonVertices = []; e.selectionRect.clear(); }
    else if (e.activeTool === 'polygon') { e.polygonVertices = []; e.selectionRect.clear(); }
    else e.resetFit();
}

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
