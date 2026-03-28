import * as PIXI from 'pixi.js';

export interface CrossplotStage {
    app: PIXI.Application;
    axisGraphics: PIXI.Graphics;
    gridGraphics: PIXI.Graphics;
    mineralGraphics: PIXI.Graphics;
    trendlineGraphics: PIXI.Graphics;
    histXGraphics: PIXI.Graphics;
    histYGraphics: PIXI.Graphics;
    selectionGraphics: PIXI.Graphics;
    selectionRect: PIXI.Graphics;
    plotContainer: PIXI.Container;
    pointsContainer: PIXI.Container;
    overlayContainer: PIXI.Container;
    plotMask: PIXI.Graphics;
    trendlineMask: PIXI.Graphics;
}

export function createCrossplotStage(container: HTMLDivElement): CrossplotStage {
    const app = new PIXI.Application({
        width: container.clientWidth,
        height: container.clientHeight,
        backgroundColor: 0x0F1117,
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
    });
    container.appendChild(app.view as HTMLCanvasElement);

    const plotContainer = new PIXI.Container();
    const plotMask = new PIXI.Graphics();
    plotContainer.mask = plotMask;

    const axisGraphics = new PIXI.Graphics();
    const gridGraphics = new PIXI.Graphics();
    const mineralGraphics = new PIXI.Graphics();
    const trendlineGraphics = new PIXI.Graphics();
    const histXGraphics = new PIXI.Graphics();
    const histYGraphics = new PIXI.Graphics();
    const selectionGraphics = new PIXI.Graphics();
    const selectionRect = new PIXI.Graphics();
    const pointsContainer = new PIXI.Container();
    const overlayContainer = new PIXI.Container();

    overlayContainer.addChild(selectionGraphics);
    plotContainer.addChild(gridGraphics);
    plotContainer.addChild(mineralGraphics);
    plotContainer.addChild(pointsContainer);
    plotContainer.addChild(overlayContainer);

    app.stage.addChild(plotContainer);
    app.stage.addChild(plotMask);

    const trendlineMask = new PIXI.Graphics();
    trendlineGraphics.mask = trendlineMask;
    app.stage.addChild(trendlineMask);
    app.stage.addChild(trendlineGraphics);
    app.stage.addChild(axisGraphics);
    app.stage.addChild(histXGraphics);
    app.stage.addChild(histYGraphics);
    app.stage.addChild(selectionRect);

    return {
        app, axisGraphics, gridGraphics, mineralGraphics, trendlineGraphics,
        histXGraphics, histYGraphics, selectionGraphics, selectionRect,
        plotContainer, pointsContainer, overlayContainer, plotMask, trendlineMask,
    };
}
