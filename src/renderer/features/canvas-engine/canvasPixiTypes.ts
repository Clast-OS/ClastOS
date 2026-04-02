import * as PIXI from 'pixi.js';

export interface CanvasPixiSetup {
    app: PIXI.Application;
    depthTrackContainer: PIXI.Container;
    selectionGraphics: PIXI.Graphics;
    formationTopsGraphics: PIXI.Graphics;
    formationLabelsContainer: PIXI.Container;
    crosshair: PIXI.Graphics;
}
