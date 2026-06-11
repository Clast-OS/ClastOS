import { drawSelectionRect } from './crossplotPreviewRenderer';
import { findNearestPoint } from './crossplotSpatialIndex';
import { hitUserNodeEndpoint, moveUserNodeEndpoint } from './crossplotUserNodeEndpointOverlay';
import type { CrossplotEngine } from './CrossplotEngine';

export function onEnginePointerDown(e: CrossplotEngine, ev: MouseEvent): void {
    const p = e.getPos(ev); e.lastPointer = p;
    const endpointHit = hitUserNodeEndpoint(e, p);
    if (endpointHit) {
        e.endpointDrag = endpointHit;
        (e.app.view as HTMLCanvasElement).style.cursor = 'grabbing';
        return;
    }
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
    if (e.endpointDrag) {
        const lines = moveUserNodeEndpoint(e, p);
        e.endpointDrag = null;
        e.options.onUserNodeEndpointCommit?.(lines);
        e.setTool(e.activeTool);
        return;
    }
    if (e.isSelecting) {
        if ((e.activeTool === 'box' || e.activeTool === 'pan') && e.selectionStart) { e.applyBox(e.selectionStart, p); e.selectionRect.clear(); }
        else if (e.activeTool === 'lasso') { e.applyPolygon(); e.selectionRect.clear(); e.polygonVertices = []; }
    }
    e.isSelecting = false; e.isPanning = false; e.setTool(e.activeTool);
}

export function onEnginePointerMove(e: CrossplotEngine, ev: MouseEvent): void {
    const p = e.getPos(ev);
    if (e.endpointDrag) {
        const lines = moveUserNodeEndpoint(e, p);
        e.options.onUserNodeEndpointDrag?.(lines);
        return;
    }
    
    // Handle panning first (works even without full viewport setup)
    if (e.isPanning && e.lastPointer) {
        if (e.viewport && e.config) {
            e.engPan(p.x - e.lastPointer.x, p.y - e.lastPointer.y);
        }
        e.lastPointer = p;
        return;
    }
    
    if (!e.viewport) return;
    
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
    else if (hitUserNodeEndpoint(e, p)) (e.app.view as HTMLCanvasElement).style.cursor = 'grab';
}

export function onEnginePointerLeave(e: CrossplotEngine): void {
    e.hoverIndex = null; e.isPanning = false; e.isSelecting = false; e.endpointDrag = null; e.lastPointer = null;
    (e.app.view as HTMLCanvasElement).style.cursor = 'grab'; e.options.onHoverOut?.();
}
