import * as PIXI from 'pixi.js';

export function buildSceneHierarchy(
    app: PIXI.Application,
    graphics: Record<string, PIXI.Graphics>,
    pointsContainer: PIXI.Container,
    overlayContainer: PIXI.Container,
    plotContainer: PIXI.Container,
): void {
    plotContainer.mask = graphics.plotMask;
    plotContainer.addChild(graphics.gridGraphics, graphics.mineralGraphics, pointsContainer, overlayContainer);
    overlayContainer.addChild(graphics.selectionGraphics);
    app.stage.addChild(plotContainer, graphics.plotMask);
    graphics.trendlineGraphics.mask = graphics.trendlineMask;
    app.stage.addChild(graphics.trendlineMask, graphics.trendlineGraphics);
    app.stage.addChild(graphics.axisGraphics, graphics.histXGraphics, graphics.histYGraphics, graphics.selectionRect);
}
