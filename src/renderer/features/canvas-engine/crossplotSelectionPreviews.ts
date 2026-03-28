import * as PIXI from 'pixi.js';

export function drawSelectionRect(
    selectionRect: PIXI.Graphics,
    start: { x: number; y: number },
    end: { x: number; y: number },
): void {
    const left = Math.min(start.x, end.x);
    const top = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    selectionRect.clear();
    selectionRect.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.8 });
    selectionRect.drawRect(left, top, width, height);
}

export function drawPolygonPreview(
    selectionRect: PIXI.Graphics,
    polygonVertices: { x: number; y: number }[],
    cursor?: { x: number; y: number },
): void {
    selectionRect.clear();
    if (polygonVertices.length === 0) return;

    selectionRect.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.8 });

    if (polygonVertices.length >= 3) {
        const start = polygonVertices[0];
        selectionRect.beginFill(0xFF0000, 0.3);
        selectionRect.drawCircle(start.x, start.y, 8);
        selectionRect.endFill();
    }

    selectionRect.moveTo(polygonVertices[0].x, polygonVertices[0].y);
    for (let i = 1; i < polygonVertices.length; i++) {
        selectionRect.lineTo(polygonVertices[i].x, polygonVertices[i].y);
    }

    if (cursor) {
        selectionRect.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.5 });
        selectionRect.lineTo(cursor.x, cursor.y);
    }
}

export function drawLassoPreview(
    selectionRect: PIXI.Graphics,
    polygonVertices: { x: number; y: number }[],
): void {
    drawPolygonPreview(selectionRect, polygonVertices);
}

export function drawBrushCursor(
    selectionRect: PIXI.Graphics,
    app: PIXI.Application,
    pos: { x: number; y: number },
    brushRadius: number,
    selectionAction: 'add' | 'remove',
    selectionHexColor: number,
): void {
    selectionRect.clear();
    const cursorColor = selectionAction === 'remove' ? 0xFF3333 : selectionHexColor;
    selectionRect.lineStyle({ width: 2, color: cursorColor, alpha: 0.8 });
    selectionRect.drawCircle(pos.x, pos.y, brushRadius);
    app.render();
}
