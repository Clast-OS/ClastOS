import * as PIXI from 'pixi.js';

export function drawBrushCursor(
    graphics: PIXI.Graphics,
    pos: { x: number; y: number },
    radius: number,
    selectionAction: 'add' | 'remove',
    selectionHexColor: number,
): void {
    graphics.clear();
    const color = selectionAction === 'remove' ? 0xFF3333 : selectionHexColor;
    graphics.lineStyle({ width: 2, color, alpha: 0.8 });
    graphics.drawCircle(pos.x, pos.y, radius);
}
