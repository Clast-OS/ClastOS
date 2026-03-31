import type { CrossplotPoint } from '../crossplot/types';
import { isPointInPolygon } from './crossplotUtils';

export function applyBoxSelection(
    start: { x: number; y: number }, end: { x: number; y: number },
    pointPositions: { x: number; y: number }[], points: CrossplotPoint[],
    selectedDepths: Set<string>, selectionAction: 'add' | 'remove',
): void {
    const left = Math.min(start.x, end.x), top = Math.min(start.y, end.y);
    const right = Math.max(start.x, end.x), bottom = Math.max(start.y, end.y);
    const ids: string[] = [];
    pointPositions.forEach((pos, i) => {
        if (pos.x >= left && pos.x <= right && pos.y >= top && pos.y <= bottom)
            ids.push(`${points[i].well_id}|${points[i].depth}`);
    });
    if (selectionAction === 'remove') ids.forEach((id) => selectedDepths.delete(id));
    else ids.forEach((id) => selectedDepths.add(id));
}

export function applyBrushSelection(
    pos: { x: number; y: number }, radius: number,
    pointPositions: { x: number; y: number }[], points: CrossplotPoint[],
    selectedDepths: Set<string>, selectionAction: 'add' | 'remove',
): boolean {
    const ids: string[] = [];
    pointPositions.forEach((pp, i) => {
        if (Math.hypot(pp.x - pos.x, pp.y - pos.y) <= radius)
            ids.push(`${points[i].well_id}|${points[i].depth}`);
    });
    if (ids.length === 0) return false;
    if (selectionAction === 'remove') ids.forEach((id) => selectedDepths.delete(id));
    else ids.forEach((id) => selectedDepths.add(id));
    return true;
}

export function applyPolygonSelection(
    vertices: { x: number; y: number }[], pointPositions: { x: number; y: number }[],
    points: CrossplotPoint[], selectedDepths: Set<string>, selectionAction: 'add' | 'remove',
): void {
    if (vertices.length < 3) return;
    const ids: string[] = [];
    pointPositions.forEach((pos, i) => {
        if (isPointInPolygon(pos, vertices)) ids.push(`${points[i].well_id}|${points[i].depth}`);
    });
    if (ids.length > 0) {
        if (selectionAction === 'remove') ids.forEach((id) => selectedDepths.delete(id));
        else ids.forEach((id) => selectedDepths.add(id));
    }
}

export function renderSelectionHighlights(
    g: import('pixi.js').Graphics, points: CrossplotPoint[],
    pointPositions: { x: number; y: number }[], selectedDepths: Set<string>,
    selectionAction: 'add' | 'remove', selectionHexColor: number, currentPointSize: number,
): void {
    g.clear();
    if (selectedDepths.size === 0) return;
    const color = selectionAction === 'remove' ? 0xFF3333 : selectionHexColor;
    g.lineStyle({ width: 2.0, color, alpha: 1.0 });
    points.forEach((p, i) => {
        if (selectedDepths.has(`${p.well_id}|${p.depth}`)) {
            const pos = pointPositions[i];
            if (pos) g.drawCircle(pos.x, pos.y, currentPointSize + 0.5);
        }
    });
}
