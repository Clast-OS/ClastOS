import * as PIXI from 'pixi.js';
import type { CanvasPixiSetup } from './canvasPixiTypes';

export function setupCanvasPixi(container: HTMLDivElement): CanvasPixiSetup {
    const app = new PIXI.Application({ width: container.clientWidth, height: container.clientHeight, backgroundColor: 0x0F1117, antialias: true, resolution: window.devicePixelRatio || 1, autoDensity: true });
    const view = app.view as HTMLCanvasElement;
    view.style.position = 'absolute';
    view.style.inset = '0';
    view.style.width = '100%';
    view.style.height = '100%';
    view.style.display = 'block';
    container.appendChild(view);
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
