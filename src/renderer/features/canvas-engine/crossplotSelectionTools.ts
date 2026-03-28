import type { CrossplotPoint } from '../crossplot/types';
import { isPointInPolygon } from './crossplotUtils';

export function applyBoxSelection(
    start: { x: number; y: number },
    end: { x: number; y: number },
    pointPositions: { x: number; y: number }[],
    points: CrossplotPoint[],
    selectedDepths: Set<string>,
    selectionAction: 'add' | 'remove',
): void {
    const left = Math.min(start.x, end.x);
    const top = Math.min(start.y, end.y);
    const right = Math.max(start.x, end.x);
    const bottom = Math.max(start.y, end.y);

    const selectedIds: string[] = [];
    pointPositions.forEach((pos, index) => {
        if (pos.x >= left && pos.x <= right && pos.y >= top && pos.y <= bottom) {
            const p = points[index];
            selectedIds.push(`${p.well_id}|${p.depth}`);
        }
    });

    if (selectionAction === 'remove') {
        selectedIds.forEach(id => selectedDepths.delete(id));
    } else {
        selectedIds.forEach(id => selectedDepths.add(id));
    }
}

export function applyBrushSelection(
    pos: { x: number; y: number },
    brushRadius: number,
    pointPositions: { x: number; y: number }[],
    points: CrossplotPoint[],
    selectedDepths: Set<string>,
    selectionAction: 'add' | 'remove',
): boolean {
    const selectedIds: string[] = [];
    pointPositions.forEach((pPos, index) => {
        const dist = Math.hypot(pPos.x - pos.x, pPos.y - pos.y);
        if (dist <= brushRadius) {
            const p = points[index];
            selectedIds.push(`${p.well_id}|${p.depth}`);
        }
    });

    if (selectedIds.length === 0) return false;

    if (selectionAction === 'remove') {
        selectedIds.forEach(id => selectedDepths.delete(id));
    } else {
        selectedIds.forEach(id => selectedDepths.add(id));
    }
    return true;
}

export function applyPolygonSelection(
    vertices: { x: number; y: number }[],
    pointPositions: { x: number; y: number }[],
    points: CrossplotPoint[],
    selectedDepths: Set<string>,
    selectionAction: 'add' | 'remove',
): void {
    if (vertices.length < 3) return;

    const selectedIds: string[] = [];
    pointPositions.forEach((pos, index) => {
        if (isPointInPolygon(pos, vertices)) {
            const p = points[index];
            selectedIds.push(`${p.well_id}|${p.depth}`);
        }
    });

    if (selectedIds.length > 0) {
        if (selectionAction === 'remove') {
            selectedIds.forEach(id => selectedDepths.delete(id));
        } else {
            selectedIds.forEach(id => selectedDepths.add(id));
        }
    }
}

export function renderSelectionHighlights(
    selectionGraphics: import('pixi.js').Graphics,
    points: CrossplotPoint[],
    pointPositions: { x: number; y: number }[],
    selectedDepths: Set<string>,
    selectionAction: 'add' | 'remove',
    selectionHexColor: number,
    currentPointSize: number,
): void {
    selectionGraphics.clear();
    if (selectedDepths.size === 0) return;

    const currentColor = selectionAction === 'remove' ? 0xFF3333 : selectionHexColor;
    selectionGraphics.lineStyle({ width: 2.0, color: currentColor, alpha: 1.0 });

    points.forEach((p, index) => {
        const pointId = `${p.well_id}|${p.depth}`;
        if (selectedDepths.has(pointId)) {
            const pos = pointPositions[index];
            if (pos) selectionGraphics.drawCircle(pos.x, pos.y, currentPointSize + 0.5);
        }
    });
}
