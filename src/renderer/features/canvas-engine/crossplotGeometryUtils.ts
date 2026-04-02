import type * as PIXI from 'pixi.js';

export function isPointInPolygon(point: { x: number; y: number }, vs: { x: number; y: number }[]): boolean {
    let inside = false;
    for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
        const xi = vs[i].x, yi = vs[i].y;
        const xj = vs[j].x, yj = vs[j].y;
        const intersect = ((yi > point.y) !== (yj > point.y))
            && (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
}

export function drawDashedLine(g: PIXI.Graphics, x1: number, y1: number, x2: number, y2: number, dash: number, gap: number): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const normalX = dx / len;
    const normalY = dy / len;
    let progress = 0;
    while (progress < len) {
        const d = Math.min(dash, len - progress);
        g.moveTo(x1 + progress * normalX, y1 + progress * normalY);
        g.lineTo(x1 + (progress + d) * normalX, y1 + (progress + d) * normalY);
        progress += dash + gap;
    }
}
