import type { CrossplotEngine } from './CrossplotEngine';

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
