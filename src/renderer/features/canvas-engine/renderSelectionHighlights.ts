import * as PIXI from 'pixi.js';
import type { CrossplotPoint } from '../crossplot/types';

export function renderSelectionHighlights(
    g: PIXI.Graphics, points: CrossplotPoint[],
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
