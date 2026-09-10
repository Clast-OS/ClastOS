import * as PIXI from 'pixi.js';
import type { CrossplotConfig, CrossplotData, CrossplotPoint, CrossplotSelectionTool, CanvasTheme } from '../crossplot/types';
import type { CrossplotEngineOptions, PlotBounds, ViewportRange } from './crossplotEngineTypes';
import { CrossplotViewport } from './CrossplotViewport';
import { renderSelectionHighlights } from './crossplotSelectionTools';
import { calculatePlotBounds, updateMask } from './crossplotSceneBuilder';
import { colorToHexNumber } from './crossplotColorUtils';
import { initCrossplotEngine } from './crossplotEngineInit';
import { renderEngine, drawEnginePoints, computeHistograms } from './crossplotEngineRenderCore';
import { onEnginePointerDown, onEnginePointerUp, onEnginePointerMove, onEnginePointerLeave, onEnginePointerWheel, onEnginePointerDblClick, makeKeyDownHandler } from './crossplotEngineEvents';
import { applyEngineBox, applyEngineBrush, applyEnginePolygon, drawEnginePolygonPreview, drawEngineBrushCursor } from './crossplotEngineSelections';

type P = { x: number; y: number };

export class CrossplotEngine {
    // ── State (accessed by sibling engine modules) ──
    app!: PIXI.Application; container!: HTMLDivElement; options!: CrossplotEngineOptions;
    hasAutoFit = false; pointTexture!: PIXI.Texture;
    currentPointSize = 3; currentPointShape = 'Circle'; currentPointBorderWidth = 0; currentPointBorderColor = '#000000';
    readonly axisGraphics = new PIXI.Graphics(); readonly gridGraphics = new PIXI.Graphics();
    readonly mineralGraphics = new PIXI.Graphics(); readonly trendlineGraphics = new PIXI.Graphics();
    readonly histXGraphics = new PIXI.Graphics(); readonly histYGraphics = new PIXI.Graphics();
    readonly selectionGraphics = new PIXI.Graphics(); readonly selectionRect = new PIXI.Graphics();
    readonly userNodeEndpointGraphics = new PIXI.Graphics();
    readonly plotContainer = new PIXI.Container(); readonly pointsContainer = new PIXI.Container();
    readonly overlayContainer = new PIXI.Container(); readonly plotMask = new PIXI.Graphics(); readonly trendlineMask = new PIXI.Graphics();
    readonly wellContainers = new Map<string, PIXI.ParticleContainer>(); readonly spritePool = new Map<string, PIXI.Sprite[]>();
    data: CrossplotData | null = null; config: CrossplotConfig | null = null; plotBounds!: PlotBounds;
    viewport: ViewportRange | null = null; depthRange: { min: number; max: number } | null = null;
    hoverIndex: number | null = null; gridBuckets = new Map<string, number[]>();
    pointPositions: P[] = []; points: CrossplotPoint[] = [];
    selectionStart: P | null = null; isPanning = false; isSelecting = false; lastPointer: P | null = null;
    selectionHexColor = 0xFFFF00; selectionColorStr = '#FFFF00'; selectionAction: 'add' | 'remove' = 'add';
    activeTool: CrossplotSelectionTool = 'pan'; brushRadius = 30; polygonVertices: P[] = [];
    selectedDepths = new Set<string>(); viewportHelper!: CrossplotViewport;
    endpointDrag: { lineId: string; pointId: string } | null = null;
    readonly onKeyDown = makeKeyDownHandler(this);
    cleanupInteraction: (() => void) | null = null;

    constructor(container: HTMLDivElement, options: CrossplotEngineOptions = {}) {
        initCrossplotEngine(this, container, options);
    }

    // ── Public API ────────────────────────────────────────────────────────────
    public destroy(): void { this.cleanupInteraction?.(); this.cleanupInteraction = null; this.app.destroy(true, { children: true, texture: true, baseTexture: true }); }
    public setTheme(theme: CanvasTheme | null): void { if (!theme?.background) return; try { const bg = colorToHexNumber(theme.background); if (this.app?.renderer?.background) this.app.renderer.background.color = bg; } catch { /**/ } this.render(); }
    public setData(data: CrossplotData, config: CrossplotConfig, reset = false, preserveViewport = false): void {
        const preservedViewport = preserveViewport && this.viewport ? { ...this.viewport } : null;
        this.data = data; this.config = config; this.viewportHelper.setConfig(config); this.points = data.points;
        if (reset) this.hasAutoFit = false;
        this.applyConfigAxisOverrides();
        if (preservedViewport) {
            this.viewportHelper.viewport = preservedViewport;
            this.viewport = preservedViewport;
        }
        this.render();
    }
    public refreshPoints(config: CrossplotConfig): void { this.config = config; this.viewportHelper.setConfig(config); this.drawPoints(); }
    public clearPaintingBuffer(): void { this.selectedDepths.clear(); this.drawPoints(); }
    public fitToData(pts: CrossplotPoint[]): void { this.viewportHelper.fitToData(pts); this.viewport = this.viewportHelper.viewport; }
    public resetFit(): void { if (this.points.length > 0) { this.fitToData(this.points); this.notifyViewportChange(); this.render(); } }
    public getHistograms(bins = 50) { return computeHistograms(this.points, this.viewport, bins); }
    public resize(): void { if (!this.app?.renderer) return; this.app.renderer.resize(this.container.clientWidth, this.container.clientHeight); this.plotBounds = calculatePlotBounds(this.container); updateMask(this.plotMask, this.trendlineMask, this.plotBounds); this.render(); }
    public setTool(tool: CrossplotSelectionTool): void { const changing = this.activeTool !== tool; this.activeTool = tool; if (changing) { this.polygonVertices = []; this.isSelecting = false; this.selectionRect.clear(); } (this.app.view as HTMLCanvasElement).style.cursor = tool === 'pan' ? 'grab' : tool === 'brush' ? 'none' : 'crosshair'; }
    public setSelectionColor(c: string): void { this.selectionColorStr = c; this.selectionHexColor = colorToHexNumber(c); this.drawPoints(); this.renderSelection(); if (this.activeTool === 'brush' && this.lastPointer) this.drawBrushCursor(this.lastPointer); }
    public setSelectionAction(a: 'add' | 'remove'): void { this.selectionAction = a; this.renderSelection(); if (this.activeTool === 'brush' && this.lastPointer) this.drawBrushCursor(this.lastPointer); }
    public renderSelection(ids?: string[]): void { if (ids) this.selectedDepths = new Set(ids); this.drawPoints(); renderSelectionHighlights(this.selectionGraphics, this.points, this.pointPositions, this.selectedDepths, this.selectionAction, this.selectionHexColor, this.currentPointSize); if (ids) this.options.onSelectionChange?.(Array.from(this.selectedDepths)); this.app.render(); }
    public clearSelection(): void { this.selectedDepths.clear(); this.renderSelection(); this.options.onSelectionChange?.([]); }
    public clearSelectionPreview(): void { this.selectionRect.clear(); this.polygonVertices = []; this.isSelecting = false; }
    public getViewport() { return this.viewport; }

    // ── Internal helpers (used by sibling modules) ────────────────────────────
    applyConfigAxisOverrides(): void { this.viewportHelper.applyConfigAxisOverrides(); this.viewport = this.viewportHelper.viewport; }
    engZoom(factor: number, cx: number, cy: number): void { this.viewportHelper.zoom(factor, cx, cy); this.viewport = this.viewportHelper.viewport; this.notifyViewportChange(); this.render(); }
    engPan(dx: number, dy: number): void { 
        if (!this.viewport || !this.config) return;
        this.viewportHelper.pan(dx, dy); 
        if (this.viewportHelper.viewport) {
            this.viewport = this.viewportHelper.viewport;
            this.notifyViewportChange();
        }
        this.render(); 
    }
    notifyViewportChange(): void { if (this.viewport) this.options.onViewportChange?.(this.viewport); }
    render(): void { renderEngine(this); }
    drawPoints(): void { drawEnginePoints(this); }
    getPos(ev: MouseEvent): P { const r = this.container.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
    applyBox = (s: P, end: P) => applyEngineBox(this, s, end);
    applyBrush = (p: P) => applyEngineBrush(this, p);
    applyPolygon = () => applyEnginePolygon(this);
    drawPolygonPreview = (cursor?: P) => drawEnginePolygonPreview(this, cursor);
    drawBrushCursor = (p: P) => drawEngineBrushCursor(this, p);

    // ── Event wiring ──────────────────────────────────────────────────────────
    onPointerDown = (e: MouseEvent) => onEnginePointerDown(this, e);
    onPointerUp = (e: MouseEvent) => onEnginePointerUp(this, e);
    onPointerMove = (e: MouseEvent) => onEnginePointerMove(this, e);
    onPointerLeave = () => onEnginePointerLeave(this);
    onPointerWheel = (e: WheelEvent) => onEnginePointerWheel(this, e);
    onPointerDblClick = () => onEnginePointerDblClick(this);
}
