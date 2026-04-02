import * as PIXI from 'pixi.js';
import type { CanvasPixiSetup } from './canvasPixiTypes';

export function setupCanvasPixi(container: HTMLDivElement): CanvasPixiSetup {
    const app = new PIXI.Application({ width: container.clientWidth, height: container.clientHeight, backgroundColor: 0x0F1117, antialias: true, resolution: window.devicePixelRatio || 1, autoDensity: true });
    container.appendChild(app.view as HTMLCanvasElement);
    const depthTrackContainer = new PIXI.Container();
    app.stage.addChild(depthTrackContainer);
    const selectionGraphics = new PIXI.Graphics();
    app.stage.addChild(selectionGraphics);
    const formationTopsGraphics = new PIXI.Graphics();
    app.stage.addChild(formationTopsGraphics);
    const formationLabelsContainer = new PIXI.Container();
    app.stage.addChild(formationLabelsContainer);
    const crosshair = new PIXI.Graphics();
    app.stage.addChild(crosshair);
    return { app, depthTrackContainer, selectionGraphics, formationTopsGraphics, formationLabelsContainer, crosshair };
}
