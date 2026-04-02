import * as PIXI from 'pixi.js';

export function drawPolygonPreview(
    graphics: PIXI.Graphics,
    vertices: { x: number; y: number }[],
    cursor?: { x: number; y: number },
): void {
    graphics.clear();
    if (vertices.length === 0) return;
    graphics.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.8 });
    if (vertices.length >= 3) {
        graphics.beginFill(0xFF0000, 0.3);
        graphics.drawCircle(vertices[0].x, vertices[0].y, 8);
        graphics.endFill();
    }
    graphics.moveTo(vertices[0].x, vertices[0].y);
    for (let i = 1; i < vertices.length; i++) {
        graphics.lineTo(vertices[i].x, vertices[i].y);
    }
    if (cursor) {
        graphics.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.5 });
        graphics.lineTo(cursor.x, cursor.y);
    }
}
