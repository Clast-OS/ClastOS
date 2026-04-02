import { applyBoxSelection, applyBrushSelection, applyPolygonSelection } from './crossplotSelectionTools';
import { drawPolygonPreview as drawPolyPreview, drawBrushCursor as drawBrush } from './crossplotPreviewRenderer';
import type { CrossplotEngine } from './CrossplotEngine';

type P = { x: number; y: number };

export function applyEngineBox(e: CrossplotEngine, start: P, end: P): void {
    applyBoxSelection(start, end, e.pointPositions, e.points, e.selectedDepths, e.selectionAction);
    e.renderSelection(); e.options.onSelectionChange?.(Array.from(e.selectedDepths));
}

export function applyEngineBrush(e: CrossplotEngine, pos: P): void {
    if (applyBrushSelection(pos, e.brushRadius, e.pointPositions, e.points, e.selectedDepths, e.selectionAction)) {
        e.renderSelection(); e.options.onSelectionChange?.(Array.from(e.selectedDepths));
    }
}

export function applyEnginePolygon(e: CrossplotEngine): void {
    applyPolygonSelection(e.polygonVertices, e.pointPositions, e.points, e.selectedDepths, e.selectionAction);
    e.renderSelection(); e.options.onSelectionChange?.(Array.from(e.selectedDepths));
}

export function drawEnginePolygonPreview(e: CrossplotEngine, cursor?: P): void {
    drawPolyPreview(e.selectionRect, e.polygonVertices, cursor);
}

export function drawEngineBrushCursor(e: CrossplotEngine, pos: P): void {
    drawBrush(e.selectionRect, pos, e.brushRadius, e.selectionAction, e.selectionHexColor);
    e.app.render();
}
