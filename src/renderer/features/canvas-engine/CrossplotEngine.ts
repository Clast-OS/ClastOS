import * as PIXI from 'pixi.js';
import type { CrossplotConfig, CrossplotData, CrossplotPoint, CrossplotSelectionTool } from '../crossplot/types';
import { evaluateLocalFilters } from './crossplotUtils';
import { CrossplotViewport } from './CrossplotViewport';
import type { CrossplotEngineOptions, PlotBounds, ViewportRange } from './crossplotEngineTypes';
import { drawSelectionRect, drawPolygonPreview, drawBrushCursor } from './crossplotPreviewRenderer';
import { applyBoxSelection, applyBrushSelection, applyPolygonSelection, renderSelectionHighlights } from './crossplotSelectionTools';
import { drawAxes } from './crossplotAxisDraw';
import { drawPoints } from './crossplotPointDraw';
import { drawHistograms } from './crossplotHistogramDraw';
import { drawMineralLines, drawTrendlines } from './crossplotOverlayDraw';
import { buildSpatialIndex, findNearestPoint, calculateDistribution } from './crossplotSpatialIndex';
import { createShapeTexture, calculatePlotBounds, updateMask, setupResizeObserver, setupInteraction } from './crossplotSceneBuilder';

export class CrossplotEngine {
    private app: PIXI.Application;
    private container: HTMLDivElement;
    private options: CrossplotEngineOptions;
    private hasAutoFit = false;
    private pointTexture: PIXI.Texture;
    private currentPointSize = 3;
    private currentPointShape = 'Circle';
    private currentPointBorderWidth = 0;
    private currentPointBorderColor = '#000000';
    private axisGraphics = new PIXI.Graphics();
    private gridGraphics = new PIXI.Graphics();
    private mineralGraphics = new PIXI.Graphics();
    private trendlineGraphics = new PIXI.Graphics();
    private histXGraphics = new PIXI.Graphics();
    private histYGraphics = new PIXI.Graphics();
    private selectionGraphics = new PIXI.Graphics();
    private selectionRect = new PIXI.Graphics();
    private plotContainer = new PIXI.Container();
    private pointsContainer = new PIXI.Container();
    private overlayContainer = new PIXI.Container();
    private plotMask = new PIXI.Graphics();
    private trendlineMask = new PIXI.Graphics();
    private wellContainers = new Map<string, PIXI.ParticleContainer>();
    private spritePool = new Map<string, PIXI.Sprite[]>();
    private data: CrossplotData | null = null;
    private config: CrossplotConfig | null = null;
    private plotBounds: PlotBounds;
    private viewport: ViewportRange | null = null;
    private hoverIndex: number | null = null;
    private gridBuckets = new Map<string, number[]>();
    private pointPositions: { x: number; y: number }[] = [];
    private points: CrossplotPoint[] = [];
    private depthRange: { min: number; max: number } | null = null;
    private selectionStart: { x: number; y: number } | null = null;
    private isPanning = false;
    private isSelecting = false;
    private lastPointer: { x: number; y: number } | null = null;
    private selectionHexColor = 0xFFFF00;
    private selectionColorStr = '#FFFF00';
    private selectionAction: 'add' | 'remove' = 'add';
    private activeTool: CrossplotSelectionTool = 'pan';
    private brushRadius = 30;
    private polygonVertices: { x: number; y: number }[] = [];
    private selectedDepths = new Set<string>();
    private viewportHelper!: CrossplotViewport;

    constructor(container: HTMLDivElement, options: CrossplotEngineOptions = {}) {
        this.container = container;
        this.options = options;
        this.app = new PIXI.Application({
            width: container.clientWidth, height: container.clientHeight,
            backgroundColor: 0x0F1117, antialias: true,
            resolution: window.devicePixelRatio || 1, autoDensity: true,
        });
        container.appendChild(this.app.view as HTMLCanvasElement);
        this.plotContainer.mask = this.plotMask;
        this.pointTexture = createShapeTexture(this.app, this.currentPointShape, this.currentPointSize, this.currentPointBorderWidth, this.currentPointBorderColor);
        this.plotContainer.addChild(this.gridGraphics, this.mineralGraphics, this.pointsContainer, this.overlayContainer);
        this.overlayContainer.addChild(this.selectionGraphics);
        this.app.stage.addChild(this.plotContainer, this.plotMask);
        this.trendlineGraphics.mask = this.trendlineMask;
        this.app.stage.addChild(this.trendlineMask, this.trendlineGraphics);
        this.app.stage.addChild(this.axisGraphics, this.histXGraphics, this.histYGraphics, this.selectionRect);
        this.plotBounds = calculatePlotBounds(this.container);
        this.viewportHelper = new CrossplotViewport(this.container);
        this.viewportHelper.setConfig(options as CrossplotConfig);
        this.viewportHelper.setPlotBounds(this.plotBounds);
        updateMask(this.plotMask, this.trendlineMask, this.plotBounds);
        setupInteraction(this.app.view as HTMLCanvasElement, {
            onDown: (e) => this.onDown(e),
            onUp: (e) => this.onUp(e),
            onMove: (e) => this.onMove(e),
            onLeave: () => this.onLeave(),
            onWheel: (e) => this.onWheel(e),
            onDblClick: () => this.onDblClick(),
            onKeyDown: this.onKeyDown,
        });
        setupResizeObserver(this.container, () => this.resize());
    }

    // ─── Public API ──────────────────────────────────────────────────────────────

    public destroy(): void {
        window.removeEventListener('keydown', this.onKeyDown);
        this.app.destroy(true, { children: true, texture: true, baseTexture: true });
    }

    public setTheme(theme: any): void {
        if (!theme?.background) return;
        try {
            const bg = parseInt(theme.background.replace('#', '0x'), 16);
            if (this.app?.renderer?.background) this.app.renderer.background.color = bg;
        } catch { /* ignore */ }
        this.render();
    }

    public setData(data: CrossplotData, config: CrossplotConfig, reset = false): void {
        this.data = data; this.config = config; this.points = data.points;
        if (reset) this.hasAutoFit = false;
        this.applyConfigAxisOverrides();
        this.render();
    }

    public refreshPoints(config: CrossplotConfig): void { this.config = config; this.drawPoints(); }
    public clearPaintingBuffer(): void { this.selectedDepths.clear(); this.drawPoints(); }

    public fitToData(pts: CrossplotPoint[]): void {
        this.viewportHelper.fitToData(pts);
        this.viewport = this.viewportHelper.viewport;
    }

    public resetFit(): void {
        if (this.points.length > 0) { this.fitToData(this.points); this.render(); }
    }

    public getHistograms(bins = 50): { x: number[]; y: number[] } {
        if (!this.viewport || !this.points.length) return { x: [], y: [] };
        const xBins = new Array(bins).fill(0), yBins = new Array(bins).fill(0);
        const { xMin, xMax, yMin, yMax } = this.viewport;
        this.points.forEach(p => {
            if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) {
                const xi = Math.floor(((p.x - xMin) / (xMax - xMin)) * bins);
                const yi = Math.floor(((p.y - yMin) / (yMax - yMin)) * bins);
                if (xi >= 0 && xi < bins) xBins[xi]++;
                if (yi >= 0 && yi < bins) yBins[yi]++;
            }
        });
        return { x: xBins, y: yBins };
    }

    public resize(): void {
        this.app.renderer.resize(this.container.clientWidth, this.container.clientHeight);
        this.plotBounds = calculatePlotBounds(this.container);
        updateMask(this.plotMask, this.trendlineMask, this.plotBounds);
        this.render();
    }

    public setTool(tool: CrossplotSelectionTool): void {
        const changing = this.activeTool !== tool;
        this.activeTool = tool;
        if (changing) { this.polygonVertices = []; this.isSelecting = false; this.selectionRect.clear(); }
        const view = this.app.view as HTMLCanvasElement;
        view.style.cursor = tool === 'pan' ? 'grab' : tool === 'brush' ? 'none' : 'crosshair';
    }

    public setSelectionColor(color: string): void {
        this.selectionColorStr = color;
        this.selectionHexColor = parseInt(color.replace('#', '0x'), 16);
        this.drawPoints(); this.renderSelection();
        if (this.activeTool === 'brush' && this.lastPointer) this.drawBrushCursor(this.lastPointer);
    }

    public setSelectionAction(action: 'add' | 'remove'): void {
        this.selectionAction = action; this.renderSelection();
        if (this.activeTool === 'brush' && this.lastPointer) this.drawBrushCursor(this.lastPointer);
    }

    public renderSelection(ids?: string[]): void {
        if (ids) this.selectedDepths = new Set(ids);
        this.drawPoints();
        renderSelectionHighlights(this.selectionGraphics, this.points, this.pointPositions, this.selectedDepths, this.selectionAction, this.selectionHexColor, this.currentPointSize);
        if (ids) this.options.onSelectionChange?.(Array.from(this.selectedDepths));
        this.app.render();
    }

    public clearSelection(): void {
        this.selectedDepths.clear(); this.renderSelection(); this.options.onSelectionChange?.([]);
    }

    public clearSelectionPreview(): void {
        this.selectionRect.clear(); this.polygonVertices = []; this.isSelecting = false;
    }

    // ─── Private helpers ─────────────────────────────────────────────────────────

    private resetViewport(): void {
        if (this.data) { this.viewportHelper.resetViewport(this.data); this.viewport = this.viewportHelper.viewport; }
    }

    private applyConfigAxisOverrides(): void {
        this.viewportHelper.applyConfigAxisOverrides();
        this.viewport = this.viewportHelper.viewport;
    }

    private zoom(factor: number, cx: number, cy: number): void {
        this.viewportHelper.zoom(factor, cx, cy); this.viewport = this.viewportHelper.viewport; this.render();
    }

    private pan(dx: number, dy: number): void {
        this.viewportHelper.pan(dx, dy); this.viewport = this.viewportHelper.viewport; this.render();
    }

    private render(): void {
        if (!this.data || !this.config) return;
        if (!this.hasAutoFit && this.points.length > 0) { this.fitToData(this.points); this.hasAutoFit = true; }
        if (!this.viewport) this.resetViewport();
        if (!this.viewport) return;
        this.ensureTexture();
        if (this.points.length) {
            const depths = this.points.map((p) => p.depth);
            this.depthRange = { min: Math.min(...depths), max: Math.max(...depths) };
        } else this.depthRange = null;
        drawAxes(this.gridGraphics, this.axisGraphics, this.plotBounds, this.viewport, this.config, this.app);
        evaluateLocalFilters(this.points, this.config);
        this.drawPoints();
        if (this.config.showMineralLines) drawMineralLines(this.mineralGraphics, this.data!.mineral_lines || [], this.viewport, this.plotBounds, this.config);
        else this.mineralGraphics.clear();
        drawHistograms(this.histXGraphics, this.histYGraphics, this.plotBounds, this.viewport, this.config, this.points);
        drawTrendlines(this.trendlineGraphics, this.config.trendlines || [], this.viewport, this.plotBounds, this.config);
        const index = buildSpatialIndex(this.points, this.viewport, this.config, this.plotBounds);
        this.gridBuckets = index.gridBuckets;
        this.pointPositions = index.pointPositions;
        calculateDistribution(this.points, this.viewport, this.config, this.options.onDistributionChange);
        this.renderSelection();
    }

    private drawPoints(): void {
        if (!this.data || !this.config || !this.viewport) return;
        this.pointPositions = drawPoints(
            this.pointsContainer, this.points, this.config, this.data, this.viewport,
            this.plotBounds, this.pointTexture, this.wellContainers, this.spritePool,
            this.selectedDepths, this.selectionHexColor, this.selectionColorStr, this.depthRange,
        ).pointPositions;
    }

    private ensureTexture(): void {
        if (!this.config) return;
        const size = Math.max(2, Math.min(10, this.config.pointSize));
        const shape = this.config.pointShape || 'Circle';
        const bw = this.config.pointBorderWidth ?? 0;
        const bc = this.config.pointBorderColor ?? '#000000';
        if (size !== this.currentPointSize || shape !== this.currentPointShape || bw !== this.currentPointBorderWidth || bc !== this.currentPointBorderColor) {
            this.currentPointSize = size; this.currentPointShape = shape;
            this.currentPointBorderWidth = bw; this.currentPointBorderColor = bc;
            this.pointTexture = createShapeTexture(this.app, shape, size, bw, bc);
            this.spritePool.clear();
            this.wellContainers.forEach((c) => c.removeChildren());
        }
    }

    // ─── Event handlers ──────────────────────────────────────────────────────────

    private pos(e: MouseEvent): { x: number; y: number } {
        const r = this.container.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    private onDown(e: MouseEvent): void {
        const { x, y } = this.pos(e);
        this.lastPointer = { x, y };
        if (this.activeTool === 'pan' && !e.shiftKey) {
            this.isPanning = true; (this.app.view as HTMLCanvasElement).style.cursor = 'grabbing'; return;
        }
        this.isSelecting = true;
        if (this.activeTool === 'box' || (this.activeTool === 'pan' && e.shiftKey)) {
            this.selectionStart = { x, y }; this.selectionRect.clear();
        } else if (this.activeTool === 'brush') {
            this.applyBrush({ x, y }); this.drawBrushCursor({ x, y });
        } else if (this.activeTool === 'polygon') {
            if (this.polygonVertices.length >= 3 && Math.hypot(x - this.polygonVertices[0].x, y - this.polygonVertices[0].y) < 15) {
                this.applyPolygon(); this.polygonVertices = []; this.isSelecting = false; this.selectionRect.clear(); return;
            }
            this.polygonVertices.push({ x, y }); this.drawPolygonPreview();
        } else if (this.activeTool === 'lasso') {
            this.polygonVertices = [{ x, y }]; this.selectionRect.clear();
        }
    }

    private onUp(e: MouseEvent): void {
        const { x, y } = this.pos(e);
        if (this.isSelecting) {
            if ((this.activeTool === 'box' || this.activeTool === 'pan') && this.selectionStart) {
                this.applyBox(this.selectionStart, { x, y }); this.selectionRect.clear();
            } else if (this.activeTool === 'lasso') {
                this.applyPolygon(); this.selectionRect.clear(); this.polygonVertices = [];
            }
        }
        this.isSelecting = false; this.isPanning = false; this.setTool(this.activeTool);
    }

    private onMove(e: MouseEvent): void {
        if (!this.viewport) return;
        const { x, y } = this.pos(e);
        if (this.isPanning && this.lastPointer) {
            this.pan(x - this.lastPointer.x, y - this.lastPointer.y);
            this.lastPointer = { x, y }; return;
        }
        this.lastPointer = { x, y };
        if (this.isSelecting) {
            if ((this.activeTool === 'box' || this.activeTool === 'pan') && this.selectionStart)
                drawSelectionRect(this.selectionRect, this.selectionStart, { x, y });
            else if (this.activeTool === 'brush') { this.applyBrush({ x, y }); this.drawBrushCursor({ x, y }); }
            else if (this.activeTool === 'lasso') { this.polygonVertices.push({ x, y }); this.drawPolygonPreview(); }
            return;
        }
        const nearest = findNearestPoint({ x, y }, this.gridBuckets, this.pointPositions);
        if (nearest === null) { if (this.hoverIndex !== null) { this.hoverIndex = null; this.options.onHoverOut?.(); } }
        else if (this.hoverIndex !== nearest) { this.hoverIndex = nearest; this.options.onHover?.(this.points[nearest], this.pointPositions[nearest]); }
        if (this.activeTool === 'brush') this.drawBrushCursor({ x, y });
        else if (this.activeTool === 'polygon' && this.polygonVertices.length > 0) this.drawPolygonPreview({ x, y });
    }

    private onLeave(): void {
        this.hoverIndex = null; this.isPanning = false; this.isSelecting = false; this.lastPointer = null;
        (this.app.view as HTMLCanvasElement).style.cursor = 'grab';
        this.options.onHoverOut?.();
    }

    private onWheel(e: WheelEvent): void {
        if (!this.viewport) return;
        e.preventDefault();
        const { x, y } = this.pos(e);
        if (e.shiftKey && this.activeTool === 'brush') {
            const d = (e.deltaY || e.deltaX) > 0 ? -2 : 2;
            this.brushRadius = Math.max(5, Math.min(300, this.brushRadius + d));
            this.lastPointer = this.lastPointer || { x, y };
            this.drawBrushCursor(this.lastPointer); e.stopPropagation(); return;
        }
        this.zoom(e.deltaY > 0 ? 1.15 : 0.87, x, y);
    }

    private onDblClick(): void {
        if (this.activeTool === 'polygon' && this.polygonVertices.length >= 3) {
            this.applyPolygon(); this.polygonVertices = []; this.selectionRect.clear();
        } else if (this.activeTool === 'polygon') {
            this.polygonVertices = []; this.selectionRect.clear();
        } else this.resetFit();
    }

    private onKeyDown = (e: KeyboardEvent): void => {
        if (e.key === 'Escape') {
            this.selectedDepths.clear(); this.renderSelection(); this.options.onSelectionChange?.([]);
            this.setTool('pan'); this.options.onToolChange?.('pan');
            this.polygonVertices = []; this.isSelecting = false; this.selectionRect.clear(); this.brushRadius = 30; return;
        }
        if (this.activeTool === 'polygon' && this.polygonVertices.length > 0 && e.key === 'Enter') {
            if (this.polygonVertices.length >= 3) this.applyPolygon();
            this.polygonVertices = []; this.isSelecting = false; this.selectionRect.clear();
        } else if (this.activeTool === 'brush' && ['+', '=', '-', '_'].includes(e.key)) {
            this.brushRadius = Math.max(5, Math.min(300, this.brushRadius + (e.key === '+' || e.key === '=' ? 2 : -2)));
            const p = this.lastPointer || { x: this.plotBounds.x + this.plotBounds.width / 2, y: this.plotBounds.y + this.plotBounds.height / 2 };
            this.drawBrushCursor(p); e.preventDefault();
        }
    };

    private applyBox(start: { x: number; y: number }, end: { x: number; y: number }): void {
        applyBoxSelection(start, end, this.pointPositions, this.points, this.selectedDepths, this.selectionAction);
        this.renderSelection(); this.options.onSelectionChange?.(Array.from(this.selectedDepths));
    }

    private applyBrush(pos: { x: number; y: number }): void {
        if (applyBrushSelection(pos, this.brushRadius, this.pointPositions, this.points, this.selectedDepths, this.selectionAction)) {
            this.renderSelection(); this.options.onSelectionChange?.(Array.from(this.selectedDepths));
        }
    }

    private applyPolygon(): void {
        applyPolygonSelection(this.polygonVertices, this.pointPositions, this.points, this.selectedDepths, this.selectionAction);
        this.renderSelection(); this.options.onSelectionChange?.(Array.from(this.selectedDepths));
    }

    private drawPolygonPreview(cursor?: { x: number; y: number }): void {
        drawPolygonPreview(this.selectionRect, this.polygonVertices, cursor);
    }

    private drawBrushCursor(pos: { x: number; y: number }): void {
        drawBrushCursor(this.selectionRect, pos, this.brushRadius, this.selectionAction, this.selectionHexColor);
        this.app.render();
    }
}
