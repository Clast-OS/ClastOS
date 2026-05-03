import * as PIXI from 'pixi.js';
import { colorToHexNumber } from '../crossplotColorUtils';

export function createShapeTexture(app: PIXI.Application, shape: string, size: number, bw: number, bc: string): PIXI.Texture {
    const g = new PIXI.Graphics();
    if (bw > 0) g.lineStyle(bw, colorToHexNumber(bc), 1);
    g.beginFill(0xFFFFFF);
    const s = shape.toLowerCase();
    if (s === 'square') g.drawRect(-size, -size, size * 2, size * 2);
    else if (s === 'diamond') g.drawPolygon([-size, 0, 0, -size, size, 0, 0, size]);
    else if (s === 'triangle') g.drawPolygon([0, -size, -size, size, size, size]);
    else if (s === 'cross' || s === 'x mark') {
        g.lineStyle(2, 0xFFFFFF);
        if (s === 'cross') { g.moveTo(-size, 0).lineTo(size, 0).moveTo(0, -size).lineTo(0, size); }
        else { g.moveTo(-size, -size).lineTo(size, size).moveTo(size, -size).lineTo(-size, size); }
    } else g.drawCircle(0, 0, size);
    g.endFill();
    return app.renderer.generateTexture(g);
}
