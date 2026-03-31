import * as PIXI from 'pixi.js';
import type { PlotBounds } from './crossplotEngineTypes';
import { MARGINS } from './crossplotEngineTypes';

export function createPixiApp(container: HTMLDivElement): PIXI.Application {
    return new PIXI.Application({
        width: container.clientWidth, height: container.clientHeight,
        backgroundColor: 0x0F1117, antialias: true,
        resolution: window.devicePixelRatio || 1, autoDensity: true,
    });
}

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

export function calculatePlotBounds(container: HTMLDivElement): PlotBounds {
    const w = Math.max(container.clientWidth, 1), h = Math.max(container.clientHeight, 1);
    const availW = Math.max(w - MARGINS.left - MARGINS.right, 1), availH = Math.max(h - MARGINS.top - MARGINS.bottom, 1);
    const size = Math.max(Math.min(availW, availH) - 20, 1);
    const x = Math.max(Math.min((w - size) / 2, w - size - MARGINS.right), MARGINS.left);
    const y = Math.max(Math.min((h - size) / 2, h - size - MARGINS.bottom), MARGINS.top);
    return { x, y, width: size, height: size };
}

export function updateMask(plotMask: PIXI.Graphics, trendlineMask: PIXI.Graphics, bounds: PlotBounds): void {
    plotMask.clear().beginFill(0xFFFFFF).drawRect(bounds.x, bounds.y, bounds.width, bounds.height).endFill();
    trendlineMask.clear().beginFill(0xFFFFFF).drawRect(bounds.x, bounds.y, bounds.width, bounds.height).endFill();
}

export function createShapeTexture(app: PIXI.Application, shape: string, size: number, bw: number, bc: string): PIXI.Texture {
    const g = new PIXI.Graphics();
    if (bw > 0) g.lineStyle(bw, parseInt(bc.replace('#', '0x'), 16), 1);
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

export function setupResizeObserver(container: HTMLDivElement, onResize: () => void): ResizeObserver {
    const obs = new ResizeObserver(() => onResize());
    obs.observe(container);
    return obs;
}

export function setupInteraction(
    view: HTMLCanvasElement,
    handlers: {
        onDown: (e: MouseEvent) => void;
        onUp: (e: MouseEvent) => void;
        onMove: (e: MouseEvent) => void;
        onLeave: () => void;
        onWheel: (e: WheelEvent) => void;
        onDblClick: () => void;
        onKeyDown: (e: KeyboardEvent) => void;
    },
): void {
    view.style.cursor = 'grab';
    view.addEventListener('mousemove', handlers.onMove);
    view.addEventListener('mouseleave', handlers.onLeave);
    view.addEventListener('mousedown', handlers.onDown);
    view.addEventListener('mouseup', handlers.onUp);
    view.addEventListener('wheel', handlers.onWheel);
    view.addEventListener('dblclick', handlers.onDblClick);
    window.addEventListener('keydown', handlers.onKeyDown);
}
