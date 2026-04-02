import * as PIXI from 'pixi.js';
import type { PlotBounds } from '../crossplotEngineTypes';

export function updateMask(plotMask: PIXI.Graphics, trendlineMask: PIXI.Graphics, bounds: PlotBounds): void {
    plotMask.clear().beginFill(0xFFFFFF).drawRect(bounds.x, bounds.y, bounds.width, bounds.height).endFill();
    trendlineMask.clear().beginFill(0xFFFFFF).drawRect(bounds.x, bounds.y, bounds.width, bounds.height).endFill();
}
