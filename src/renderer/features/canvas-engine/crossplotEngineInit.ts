import * as PIXI from 'pixi.js';
import type { CrossplotConfig } from '../crossplot/types';
import type { CrossplotEngineOptions } from './crossplotEngineTypes';
import { CrossplotViewport } from './CrossplotViewport';
import { createShapeTexture, calculatePlotBounds, updateMask, setupResizeObserver, setupInteraction } from './crossplotSceneBuilder';
import type { CrossplotEngine } from './CrossplotEngine';

export function initCrossplotEngine(e: CrossplotEngine, container: HTMLDivElement, options: CrossplotEngineOptions): void {
    e.container = container;
    e.options = options;
    e.app = new PIXI.Application({
        width: container.clientWidth, height: container.clientHeight,
        backgroundColor: 0x0F1117, antialias: true,
        resolution: window.devicePixelRatio || 1, autoDensity: true,
    });
    container.appendChild(e.app.view as HTMLCanvasElement);
    e.plotContainer.mask = e.plotMask;
    e.pointTexture = createShapeTexture(e.app, e.currentPointShape, e.currentPointSize, e.currentPointBorderWidth, e.currentPointBorderColor);
    e.plotContainer.addChild(e.gridGraphics, e.mineralGraphics, e.pointsContainer, e.overlayContainer);
    e.overlayContainer.addChild(e.selectionGraphics, e.userNodeEndpointGraphics);
    e.app.stage.addChild(e.plotContainer, e.plotMask);
    e.trendlineGraphics.mask = e.trendlineMask;
    e.app.stage.addChild(e.trendlineMask, e.trendlineGraphics);
    e.app.stage.addChild(e.axisGraphics, e.histXGraphics, e.histYGraphics, e.selectionRect);
    e.plotBounds = calculatePlotBounds(container);
    e.viewportHelper = new CrossplotViewport(container);
    e.viewportHelper.setConfig(options as CrossplotConfig);
    e.viewportHelper.setPlotBounds(e.plotBounds);
    updateMask(e.plotMask, e.trendlineMask, e.plotBounds);
    e.cleanupInteraction = setupInteraction(e.app.view as HTMLCanvasElement, {
        onDown: (ev) => e.onPointerDown(ev), onUp: (ev) => e.onPointerUp(ev),
        onMove: (ev) => e.onPointerMove(ev), onLeave: () => e.onPointerLeave(),
        onWheel: (ev) => e.onPointerWheel(ev), onDblClick: () => e.onPointerDblClick(),
        onKeyDown: e.onKeyDown,
    });
    setupResizeObserver(container, () => e.resize());
}
