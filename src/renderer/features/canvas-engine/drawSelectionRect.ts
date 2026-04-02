import * as PIXI from 'pixi.js';

export function drawSelectionRect(
    graphics: PIXI.Graphics,
    start: { x: number; y: number },
    end: { x: number; y: number },
): void {
    graphics.clear();
    const left = Math.min(start.x, end.x);
    const top = Math.min(start.y, end.y);
    graphics.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.8 });
    graphics.drawRect(left, top, Math.abs(end.x - start.x), Math.abs(end.y - start.y));
}
