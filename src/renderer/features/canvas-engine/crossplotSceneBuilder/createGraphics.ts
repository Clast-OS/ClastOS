import * as PIXI from 'pixi.js';

export function createGraphics(): Record<string, PIXI.Graphics> {
    return {
        axisGraphics: new PIXI.Graphics(),
        gridGraphics: new PIXI.Graphics(),
        mineralGraphics: new PIXI.Graphics(),
        trendlineGraphics: new PIXI.Graphics(),
        histXGraphics: new PIXI.Graphics(),
        histYGraphics: new PIXI.Graphics(),
        selectionGraphics: new PIXI.Graphics(),
        selectionRect: new PIXI.Graphics(),
        plotMask: new PIXI.Graphics(),
        trendlineMask: new PIXI.Graphics(),
    };
}
