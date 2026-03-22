import * as PIXI from 'pixi.js';
import type { CrossplotConfig, CrossplotData, CrossplotPoint, CrossplotTrendline, MineralLine, DistributionStats, CrossplotSelectionTool } from '../features/crossplot/types';

interface CrossplotEngineOptions {
    onHover?: (point: CrossplotPoint, screen: { x: number; y: number }) => void;
    onHoverOut?: () => void;
    onSelectionChange?: (ids: string[]) => void;
    onDistributionChange?: (stats: DistributionStats) => void;
    onToolChange?: (tool: CrossplotSelectionTool) => void;
}

interface PlotBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

interface ViewportRange {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
}


const MARGINS = {
    left: 70,
    right: 80,
    top: 80,
    bottom: 60,
};

const CELL_SIZE = 50;

export class CrossplotEngine {
    private app: PIXI.Application;
    private container: HTMLDivElement;
    private options: CrossplotEngineOptions;
    private hasAutoFit = false;
    private pointTexture: PIXI.Texture;
    private currentPointSize: number;
    private currentPointShape: string = 'Circle';
    private currentPointBorderWidth: number = 0;
    private currentPointBorderColor: string = '#000000';
    private axisGraphics: PIXI.Graphics;
    private gridGraphics: PIXI.Graphics;
    private mineralGraphics: PIXI.Graphics;
    private trendlineGraphics: PIXI.Graphics;
    private histXGraphics: PIXI.Graphics;
    private histYGraphics: PIXI.Graphics;
    private selectionGraphics: PIXI.Graphics;
    private selectionRect: PIXI.Graphics;
    private plotContainer: PIXI.Container;
    private pointsContainer: PIXI.Container;
    private overlayContainer: PIXI.Container;
    private plotMask: PIXI.Graphics;
    private trendlineMask: PIXI.Graphics;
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
    private selectionHexColor: number = 0xFFFF00;
    private selectionColorStr: string = '#FFFF00';
    private selectionAction: 'add' | 'remove' = 'add';
    private activeTool: CrossplotSelectionTool = 'pan';
    private brushRadius = 30;
    private polygonVertices: { x: number; y: number }[] = [];
    private selectedDepths: Set<string> = new Set(); // Stores "wellId|depth"
    private boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);

    constructor(container: HTMLDivElement, options: CrossplotEngineOptions = {}) {
        this.container = container;
        this.options = options;
        this.app = new PIXI.Application({
            width: container.clientWidth,
            height: container.clientHeight,
            backgroundColor: 0x0F1117, // Initial default until config is loaded
            antialias: true,
            resolution: window.devicePixelRatio || 1,
            autoDensity: true,
        });
        container.appendChild(this.app.view as HTMLCanvasElement);

        this.plotContainer = new PIXI.Container();
        this.plotMask = new PIXI.Graphics();
        this.plotContainer.mask = this.plotMask;

        this.axisGraphics = new PIXI.Graphics();
        this.gridGraphics = new PIXI.Graphics();
        this.mineralGraphics = new PIXI.Graphics();
        this.trendlineGraphics = new PIXI.Graphics();
        this.histXGraphics = new PIXI.Graphics();
        this.histYGraphics = new PIXI.Graphics();
        this.selectionGraphics = new PIXI.Graphics();
        this.selectionRect = new PIXI.Graphics();

        this.plotBounds = this.calculatePlotBounds();
        this.currentPointSize = 3;
        this.currentPointShape = 'Circle';
        this.currentPointBorderWidth = 0;
        this.currentPointBorderColor = '#000000';
        this.pointTexture = this.createShapeTexture(
            this.currentPointShape, 
            this.currentPointSize,
            this.currentPointBorderWidth,
            this.currentPointBorderColor
        );

        this.pointsContainer = new PIXI.Container();
        this.overlayContainer = new PIXI.Container();

        // Grid and points go inside the masked container
        this.plotContainer.addChild(this.gridGraphics);
        this.plotContainer.addChild(this.mineralGraphics);
        this.plotContainer.addChild(this.pointsContainer);
        this.plotContainer.addChild(this.overlayContainer);
        
        // Overlay container holds selection highlights on top of points
        this.overlayContainer.addChild(this.selectionGraphics);
        
        // Add containers to stage
        this.app.stage.addChild(this.plotContainer);
        this.app.stage.addChild(this.plotMask); // Mask must be on stage

        // Trendlines sit ABOVE all data points (including ParticleContainers).
        // They live on the top-level stage and get their own plot-area clipping mask.
        this.trendlineMask = new PIXI.Graphics();
        this.trendlineGraphics.mask = this.trendlineMask;
        this.app.stage.addChild(this.trendlineMask);
        this.app.stage.addChild(this.trendlineGraphics);
        
        // Axes, Histograms and Selection Rect (marquee) should be ABOVE the mask/points
        this.app.stage.addChild(this.axisGraphics);
        this.app.stage.addChild(this.histXGraphics);
        this.app.stage.addChild(this.histYGraphics);
        this.app.stage.addChild(this.selectionRect);

        this.updateMask();
        this.setupInteraction();
        this.setupResizeObserver();
    }

    public destroy(): void {
        window.removeEventListener('keydown', this.boundKeyDown);
        this.app.destroy(true, { children: true, texture: true, baseTexture: true });
    }

    public setTheme(theme: any): void {
        if (!theme || !theme.background) {
            console.warn('CrossplotEngine: Received invalid theme', theme);
            return;
        }
        try {
            const backgroundColor = parseInt(theme.background.replace('#', '0x'), 16);
            if (this.app?.renderer?.background) {
                this.app.renderer.background.color = backgroundColor;
            }
        } catch (e) {
            console.error('CrossplotEngine: Failed to apply theme background', e);
        }
        this.render();
    }

    private getThemeColors() {
        const isLight = this.config?.lightMode ?? false;
        return {
            background: isLight ? 0xF8FAFC : 0x0F1117,
            axis: isLight ? 0xCBD5E1 : 0x1E2A38,
            tickLabel: isLight ? 0x475569 : 0xCBD5E1,
            title: isLight ? 0x1E293B : 0xE2E8F0,
        };
    }

    public setData(data: CrossplotData, config: CrossplotConfig, shouldResetViewport = false): void {
        this.data = data;
        this.config = config;
        this.points = data.points;
        if (shouldResetViewport) {
            this.hasAutoFit = false;
        }
        // Apply any user-set axis range overrides from config to the viewport
        this.applyConfigAxisOverrides();
        this.render();
    }

    /** Immediately re-draws points with a fresh config (e.g. after group deletion). No data re-fetch needed. */
    public refreshPoints(config: CrossplotConfig): void {
        this.config = config;
        this.drawPoints();
    }

    /**
     * Clears the engine's internal live-painting selection buffer.
     * Unlike renderSelection([]), this does NOT fire onSelectionChange,
     * so it won't corrupt selectionSource in the app store.
     */
    public clearPaintingBuffer(): void {
        this.selectedDepths.clear();
        this.drawPoints();
    }

    public fitToData(points: CrossplotPoint[]): void {
        if (!points.length) return;

        const xs = points.map(p => p.x).filter(v => isFinite(v));
        const ys = points.map(p => p.y).filter(v => isFinite(v));

        if (!xs.length || !ys.length) return;

        const xMin = Math.min(...xs);
        const xMax = Math.max(...xs);
        const yMin = Math.min(...ys);
        const yMax = Math.max(...ys);

        const xPad = (xMax - xMin) * 0.10;
        const yPad = (yMax - yMin) * 0.10;

        this.viewport = {
            xMin: xMin - xPad,
            xMax: xMax + xPad,
            yMin: yMin - yPad,
            yMax: yMax + yPad,
        };
    }

    public resetFit(): void {
        if (this.points.length > 0) {
            this.fitToData(this.points);
            this.render();
        }
    }

    public getHistograms(bins: number = 50): { x: number[]; y: number[] } {
        if (!this.viewport || !this.points.length) {
            return { x: [], y: [] };
        }
        const xBins = new Array(bins).fill(0);
        const yBins = new Array(bins).fill(0);
        const { xMin, xMax, yMin, yMax } = this.viewport;

        this.points.forEach(p => {
            if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) {
                const xIdx = Math.floor(((p.x - xMin) / (xMax - xMin)) * bins);
                const yIdx = Math.floor(((p.y - yMin) / (yMax - yMin)) * bins);
                if (xIdx >= 0 && xIdx < bins) xBins[xIdx]++;
                if (yIdx >= 0 && yIdx < bins) yBins[yIdx]++;
            }
        });
        return { x: xBins, y: yBins };
    }

    public resize(): void {
        this.app.renderer.resize(this.container.clientWidth, this.container.clientHeight);
        this.plotBounds = this.calculatePlotBounds();
        this.updateMask();
        this.render();
    }

    public setTool(tool: CrossplotSelectionTool): void {
        const isChanging = this.activeTool !== tool;
        this.activeTool = tool;
        const view = this.app.view as HTMLCanvasElement;
        
        // Clear active selecting state when CHANGING tools
        if (isChanging) {
            this.polygonVertices = [];
            this.isSelecting = false;
            this.selectionRect.clear();
        }

        switch (tool) {
            case 'pan': view.style.cursor = 'grab'; break;
            case 'box': 
            case 'polygon': 
            case 'lasso': view.style.cursor = 'crosshair'; break;
            case 'brush': view.style.cursor = 'none'; break;
        }
    }

    public setSelectionColor(color: string): void {
        this.selectionColorStr = color;
        this.selectionHexColor = parseInt(color.replace('#', '0x'), 16);
        this.drawPoints(); // Refresh point colors
        this.renderSelection();
        if (this.activeTool === 'brush' && this.lastPointer) {
            this.drawBrushCursor(this.lastPointer);
        }
    }

    public setSelectionAction(action: 'add' | 'remove'): void {
        this.selectionAction = action;
        this.renderSelection();
        // Visual feedback for eraser mode
        if (this.activeTool === 'brush' && this.lastPointer) {
            this.drawBrushCursor(this.lastPointer);
        }
    }

    private updateMask(): void {
        this.plotMask.clear();
        this.plotMask.beginFill(0xFFFFFF);
        this.plotMask.drawRect(
            this.plotBounds.x,
            this.plotBounds.y,
            this.plotBounds.width,
            this.plotBounds.height
        );
        this.plotMask.endFill();
        // Keep trendline clip mask in sync with plot area
        if (this.trendlineMask) {
            this.trendlineMask.clear();
            this.trendlineMask.beginFill(0xFFFFFF);
            this.trendlineMask.drawRect(
                this.plotBounds.x,
                this.plotBounds.y,
                this.plotBounds.width,
                this.plotBounds.height
            );
            this.trendlineMask.endFill();
        }
    }

    private calculatePlotBounds(): PlotBounds {
        const width = Math.max(this.container.clientWidth, 1);
        const height = Math.max(this.container.clientHeight, 1);
        
        const availableW = Math.max(width - MARGINS.left - MARGINS.right, 1);
        const availableH = Math.max(height - MARGINS.top - MARGINS.bottom, 1);
        
        // Maintain a strict 1:1 aspect ratio and shrink slightly (-20px)
        const plotSize = Math.max(Math.min(availableW, availableH) - 20, 1);
        
        // Perfectly center the square within the ENTIRE canvas container
        let x = (width - plotSize) / 2;
        let y = (height - plotSize) / 2;
        
        // Clamp to prevent violating the label/histogram margins
        x = Math.max(x, MARGINS.left);
        x = Math.min(x, width - plotSize - MARGINS.right);
        
        y = Math.max(y, MARGINS.top);
        y = Math.min(y, height - plotSize - MARGINS.bottom);

        return { x, y, width: plotSize, height: plotSize };
    }

    private resetViewport(): void {
        if (!this.data) {
            return;
        }
        const xMin = this.config?.xMin ?? this.data.x_range.min ?? 0;
        const xMax = this.config?.xMax ?? this.data.x_range.max ?? 1;
        const yMin = this.config?.yMin ?? this.data.y_range.min ?? 0;
        const yMax = this.config?.yMax ?? this.data.y_range.max ?? 1;
        this.viewport = { xMin, xMax, yMin, yMax };
    }

    /** Patches the current viewport with any user-set axis range overrides from the config. */
    private applyConfigAxisOverrides(): void {
        if (!this.viewport || !this.config) return;
        if (this.config.xMin != null) this.viewport.xMin = this.config.xMin;
        if (this.config.xMax != null) this.viewport.xMax = this.config.xMax;
        if (this.config.yMin != null) this.viewport.yMin = this.config.yMin;
        if (this.config.yMax != null) this.viewport.yMax = this.config.yMax;
    }

    private createShapeTexture(shape: string, size: number, borderWidth: number, borderColor: string): PIXI.Texture {
        const g = new PIXI.Graphics();
        const tintColor = this.hexToTint(borderColor);
        
        if (borderWidth > 0) {
            g.lineStyle(borderWidth, tintColor, 1);
        }
        
        g.beginFill(0xFFFFFF); // Fill is white to allow tinting
        
        const s = shape.toLowerCase();
        if (s === 'square') {
            g.drawRect(-size, -size, size * 2, size * 2);
        } else if (s === 'diamond') {
            g.drawPolygon([-size, 0, 0, -size, size, 0, 0, size]);
        } else if (s === 'triangle') {
            g.drawPolygon([0, -size, -size, size, size, size]);
        } else if (s === 'cross') {
            g.lineStyle(2, 0xFFFFFF); // Special case for line-based shapes
            g.moveTo(-size, 0);
            g.lineTo(size, 0);
            g.moveTo(0, -size);
            g.lineTo(0, size);
        } else if (s === 'x mark') {
            g.lineStyle(2, 0xFFFFFF);
            g.moveTo(-size, -size);
            g.lineTo(size, size);
            g.moveTo(size, -size);
            g.lineTo(-size, size);
        } else {
            // Default: Circle
            g.drawCircle(0, 0, size);
        }
        
        g.endFill();
        return this.app.renderer.generateTexture(g);
    }

    private setupResizeObserver(): void {
        const observer = new ResizeObserver(() => {
            this.resize();
        });
        observer.observe(this.container);
    }

    private setupInteraction(): void {
        const view = this.app.view as HTMLCanvasElement;
        view.style.cursor = 'grab';
        view.addEventListener('mousemove', (event) => this.handlePointerMove(event));
        view.addEventListener('mouseleave', () => this.handlePointerLeave());
        view.addEventListener('mousedown', (event) => this.handlePointerDown(event));
        view.addEventListener('mouseup', (event) => this.handlePointerUp(event));
        view.addEventListener('wheel', (event) => this.handleWheel(event));
        view.addEventListener('dblclick', () => this.handleDoubleClick());
        
        // Keydown for closing/canceling selections
        window.addEventListener('keydown', this.boundKeyDown);
    }

    private handlePointerDown(event: MouseEvent): void {
        const view = this.app.view as HTMLCanvasElement;
        const rect = this.container.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        this.lastPointer = { x, y };

        if (this.activeTool === 'pan' && !event.shiftKey) {
            this.isPanning = true;
            view.style.cursor = 'grabbing';
            return;
        }

        // Selection starts
        this.isSelecting = true;
        
        if (this.activeTool === 'box' || (this.activeTool === 'pan' && event.shiftKey)) {
            this.selectionStart = { x, y };
            this.selectionRect.clear();
        } else if (this.activeTool === 'brush') {
            this.applyBrushSelection({ x, y });
            this.drawBrushCursor({ x, y });
        } else if (this.activeTool === 'polygon') {
            // Check for proximity to first vertex to close
            if (this.polygonVertices.length >= 3) {
                const start = this.polygonVertices[0];
                const dist = Math.hypot(x - start.x, y - start.y);
                if (dist < 15) { // 15px proximity
                    this.applyPolygonSelection(this.polygonVertices);
                    this.polygonVertices = [];
                    this.isSelecting = false;
                    this.selectionRect.clear();
                    return;
                }
            }
            this.polygonVertices.push({ x, y });
            this.drawPolygonPreview();
        } else if (this.activeTool === 'lasso') {
            this.polygonVertices = [{ x, y }];
            this.selectionRect.clear();
        }
    }

    private handlePointerUp(event: MouseEvent): void {
        const rect = this.container.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        if (this.isSelecting) {
            if ((this.activeTool === 'box' || this.activeTool === 'pan') && this.selectionStart) {
                this.applyBoxSelection(this.selectionStart, { x, y });
                this.selectionRect.clear();
            } else if (this.activeTool === 'lasso') {
                this.applyPolygonSelection(this.polygonVertices);
                this.selectionRect.clear();
                this.polygonVertices = [];
            }
            // Polygon tool doesn't end on mouseUp; it ends on double-click or enter
        }

        this.isSelecting = false;
        this.isPanning = false;
        this.setTool(this.activeTool);
    }

    private handlePointerMove(event: MouseEvent): void {
        if (!this.viewport) {
            return;
        }
        const rect = this.container.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        // Check panning FIRST — isPanning must win even if isSelecting got stuck
        if (this.isPanning && this.lastPointer) {
            const dx = x - this.lastPointer.x;
            const dy = y - this.lastPointer.y;
            this.pan(dx, dy);
            this.lastPointer = { x, y };
            return;
        }

        this.lastPointer = { x, y };

        if (this.isSelecting) {
            if ((this.activeTool === 'box' || this.activeTool === 'pan') && this.selectionStart) {
                this.drawSelectionRect(this.selectionStart, { x, y });
            } else if (this.activeTool === 'brush') {
                this.applyBrushSelection({ x, y });
                this.drawBrushCursor({ x, y });
            } else if (this.activeTool === 'lasso') {
                this.polygonVertices.push({ x, y });
                this.drawLassoPreview();
            }
            return;
        }

        this.handleHover({ x, y });
        if (this.activeTool === 'brush') {
            this.drawBrushCursor({ x, y });
        } else if (this.activeTool === 'polygon' && this.polygonVertices.length > 0) {
            this.drawPolygonPreview({ x, y });
        }
    }

    private handlePointerLeave(): void {
        this.hoverIndex = null;
        this.isPanning = false;
        this.isSelecting = false;
        this.lastPointer = null;
        const view = this.app.view as HTMLCanvasElement;
        view.style.cursor = 'grab';
        this.options.onHoverOut?.();
    }

    private handleWheel(event: WheelEvent): void {
        if (!this.viewport) {
            return;
        }
        event.preventDefault();
        const rect = this.container.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        if (event.shiftKey && this.activeTool === 'brush') {
            // Combine deltas because some browsers/platforms swap X and Y when Shift is held
            const wheelDelta = event.deltaY || event.deltaX;
            if (Math.abs(wheelDelta) > 0) {
                const delta = wheelDelta > 0 ? -2 : 2;
                this.brushRadius = Math.max(5, Math.min(300, this.brushRadius + delta));
                
                this.lastPointer = this.lastPointer || { x, y };
                this.drawBrushCursor(this.lastPointer);
            }
            
            event.stopPropagation();
            return;
        }

        const factor = event.deltaY > 0 ? 1.15 : 0.87;
        this.zoom(factor, x, y);
    }

    private handleDoubleClick(): void {
        if (this.activeTool === 'polygon' && this.polygonVertices.length >= 3) {
            this.applyPolygonSelection(this.polygonVertices);
            this.polygonVertices = [];
            this.selectionRect.clear();
            return;
        } else if (this.activeTool === 'polygon' && this.polygonVertices.length > 0) {
            // If polygon tool is active but less than 3 vertices, clear the partial polygon
            this.polygonVertices = [];
            this.selectionRect.clear();
            return;
        }
        this.resetFit();
    }

    private handleKeyDown(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            // Global Escape: Clear selection and reset to pan
            this.selectedDepths.clear();
            this.renderSelection();
            this.options.onSelectionChange?.([]);
            
            this.setTool('pan');
            this.options.onToolChange?.('pan');
            
            this.polygonVertices = [];
            this.isSelecting = false;
            this.selectionRect.clear();
            this.brushRadius = 30; // Reset brush size
            return;
        }

        if (this.activeTool === 'polygon' && this.polygonVertices.length > 0) {
            if (event.key === 'Enter') {
                if (this.polygonVertices.length >= 3) {
                    this.applyPolygonSelection(this.polygonVertices);
                }
                this.polygonVertices = [];
                this.isSelecting = false;
                this.selectionRect.clear();
            }
        } else if (this.activeTool === 'brush') {
            const key = event.key;
            if (key === '+' || key === '=' || key === '-' || key === '_') {
                const delta = (key === '+' || key === '=') ? 2 : -2;
                this.brushRadius = Math.max(5, Math.min(300, this.brushRadius + delta));
                
                // Fallback to center if no last pointer
                const pointer = this.lastPointer || { 
                    x: this.plotBounds.x + this.plotBounds.width/2, 
                    y: this.plotBounds.y + this.plotBounds.height/2 
                };
                this.drawBrushCursor(pointer);
                event.preventDefault();
            }
        }
    }

    private zoom(factor: number, centerX: number, centerY: number): void {
        if (!this.viewport || !this.config) {
            return;
        }

        const x0 = this.pixelToX(centerX);
        const y0 = this.pixelToY(centerY);

        // Zoom X
        if (this.config.xLog) {
            const minLog = Math.log10(Math.max(this.viewport.xMin, 1e-6));
            const maxLog = Math.log10(Math.max(this.viewport.xMax, 1e-6));
            const centerLog = Math.log10(Math.max(x0, 1e-6));
            const newRange = (maxLog - minLog) * factor;
            const ratio = (centerLog - minLog) / (maxLog - minLog || 1);
            this.viewport.xMin = Math.pow(10, centerLog - ratio * newRange);
            this.viewport.xMax = Math.pow(10, centerLog + (1 - ratio) * newRange);
        } else {
            const newRange = (this.viewport.xMax - this.viewport.xMin) * factor;
            const ratio = (x0 - this.viewport.xMin) / (this.viewport.xMax - this.viewport.xMin || 1);
            this.viewport.xMin = x0 - ratio * newRange;
            this.viewport.xMax = x0 + (1 - ratio) * newRange;
        }

        // Zoom Y
        if (this.config.yLog) {
            const minLog = Math.log10(Math.max(this.viewport.yMin, 1e-6));
            const maxLog = Math.log10(Math.max(this.viewport.yMax, 1e-6));
            const centerLog = Math.log10(Math.max(y0, 1e-6));
            const newRange = (maxLog - minLog) * factor;
            const ratio = (centerLog - minLog) / (maxLog - minLog || 1);
            this.viewport.yMin = Math.pow(10, centerLog - ratio * newRange);
            this.viewport.yMax = Math.pow(10, centerLog + (1 - ratio) * newRange);
        } else {
            const newRange = (this.viewport.yMax - this.viewport.yMin) * factor;
            const ratio = (y0 - this.viewport.yMin) / (this.viewport.yMax - this.viewport.yMin || 1);
            this.viewport.yMin = y0 - ratio * newRange;
            this.viewport.yMax = y0 + (1 - ratio) * newRange;
        }

        this.render();
    }

    private pan(dx: number, dy: number): void {
        if (!this.viewport || !this.config) {
            return;
        }

        // X shift
        const xDist = this.config.xLog
            ? (Math.log10(Math.max(this.viewport.xMax, 1e-6)) - Math.log10(Math.max(this.viewport.xMin, 1e-6)))
            : (this.viewport.xMax - this.viewport.xMin);
        const xShift = (dx / this.plotBounds.width) * xDist;
        const xDir = this.config.xReversed ? 1 : -1;

        if (this.config.xLog) {
            const minLog = Math.log10(Math.max(this.viewport.xMin, 1e-6));
            const maxLog = Math.log10(Math.max(this.viewport.xMax, 1e-6));
            this.viewport.xMin = Math.pow(10, minLog + xShift * xDir);
            this.viewport.xMax = Math.pow(10, maxLog + xShift * xDir);
        } else {
            this.viewport.xMin += xShift * xDir;
            this.viewport.xMax += xShift * xDir;
        }

        // Y shift
        const yDist = this.config.yLog
            ? (Math.log10(Math.max(this.viewport.yMax, 1e-6)) - Math.log10(Math.max(this.viewport.yMin, 1e-6)))
            : (this.viewport.yMax - this.viewport.yMin);
        const yShift = (dy / this.plotBounds.height) * yDist;
        const yDir = this.config.yReversed ? -1 : 1;

        if (this.config.yLog) {
            const minLog = Math.log10(Math.max(this.viewport.yMin, 1e-6));
            const maxLog = Math.log10(Math.max(this.viewport.yMax, 1e-6));
            this.viewport.yMin = Math.pow(10, minLog + yShift * yDir);
            this.viewport.yMax = Math.pow(10, maxLog + yShift * yDir);
        } else {
            this.viewport.yMin += yShift * yDir;
            this.viewport.yMax += yShift * yDir;
        }

        this.render();
    }

    private render(): void {
        if (!this.data || !this.config) {
            return;
        }

        if (!this.hasAutoFit && this.points.length > 0) {
            this.fitToData(this.points);
            this.hasAutoFit = true;
        }

        if (!this.viewport) {
            this.resetViewport();
        }

        if (!this.viewport) {
            return;
        }

        this.ensureTexture();
        if (this.points.length) {
            const depths = this.points.map((item) => item.depth);
            this.depthRange = { min: Math.min(...depths), max: Math.max(...depths) };
        } else {
            this.depthRange = null;
        }
        this.drawAxes();
        this.evaluateLocalFilters();
        this.drawPoints();
        if (this.config.showMineralLines) {
            this.drawMineralLines(this.data.mineral_lines || []);
        } else {
            this.mineralGraphics.clear();
        }
        this.drawHistograms();
        this.drawTrendlines(this.config.trendlines || []);
        this.buildSpatialIndex();
        this.calculateDistribution();
        this.renderSelection();
    }

    private calculateDistribution(): void {
        if (!this.data || !this.viewport || !this.config || !this.options.onDistributionChange) {
            return;
        }

        const stats: DistributionStats = {
            visible: 0,
            filtered: 0,
            outLeft: 0,
            outRight: 0,
            outTop: 0,
            outBottom: 0
        };

        const { xMin, xMax, yMin, yMax } = this.viewport;
        const visibleWells = new Set(this.config.datasets.filter(d => d.visible).map(d => d.wellId));

        this.points.forEach(p => {
            if (!visibleWells.has(p.well_id)) return;

            if (!p.passes_filters) {
                stats.filtered++;
                return;
            }

            const inX = p.x >= xMin && p.x <= xMax;
            const inY = p.y >= yMin && p.y <= yMax;

            if (inX && inY) {
                stats.visible++;
            } else {
                // Out of bounds - check directions
                if (p.x < xMin) stats.outLeft++;
                if (p.x > xMax) stats.outRight++;
                if (p.y < yMin) stats.outTop++;
                if (p.y > yMax) stats.outBottom++;
            }
        });

        this.options.onDistributionChange(stats);
    }

    private drawHistograms(): void {
        this.histXGraphics.clear();
        this.histYGraphics.clear();

        if (!this.viewport || !this.config || !this.points.length) {
            return;
        }

        const bins = 50;
        const { xMin, xMax, yMin, yMax } = this.viewport;

        // Group bin counts by well_id
        const wellCountsX = new Map<string, number[]>();
        const wellCountsY = new Map<string, number[]>();
        const visibleWellIds = new Set(this.config.datasets.filter(d => d.visible).map(d => d.wellId));
        const wellColorMap = new Map(this.config.datasets.map(d => [d.wellId, d.color]));

        this.points.forEach(p => {
            if (!visibleWellIds.has(p.well_id)) return;
            if (!p.passes_filters) return;
            if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) {
                const xIdx = Math.floor(((p.x - xMin) / (xMax - xMin)) * bins);
                const yIdx = Math.floor(((p.y - yMin) / (yMax - yMin)) * bins);
                
                if (xIdx >= 0 && xIdx < bins) {
                    if (!wellCountsX.has(p.well_id)) wellCountsX.set(p.well_id, new Array(bins).fill(0));
                    wellCountsX.get(p.well_id)![xIdx]++;
                }
                if (yIdx >= 0 && yIdx < bins) {
                    if (!wellCountsY.has(p.well_id)) wellCountsY.set(p.well_id, new Array(bins).fill(0));
                    wellCountsY.get(p.well_id)![yIdx]++;
                }
            }
        });

        // Combined totals for scaling (or max per well depends on design, let's use max of total for stable axis)
        const totalX = new Array(bins).fill(0);
        const totalY = new Array(bins).fill(0);
        wellCountsX.forEach(counts => counts.forEach((c, i) => totalX[i] += c));
        wellCountsY.forEach(counts => counts.forEach((c, i) => totalY[i] += c));

        const maxCountX = Math.max(...totalX, 1);
        const maxCountY = Math.max(...totalY, 1);

        const hexToNumber = (hex: string) => parseInt(hex.replace('#', ''), 16);

        // Draw Top Histogram (X)
        if (this.config.showXHist) {
            const histHeight = 45;
            const barWidth = this.plotBounds.width / bins;
            const yBase = this.plotBounds.y - 4;

            wellCountsX.forEach((counts, wellId) => {
                const colorHex = wellColorMap.get(wellId) || '#8B5CF6';
                const colorNum = hexToNumber(colorHex);
                this.histXGraphics.beginFill(colorNum, 0.4);
                this.histXGraphics.lineStyle(1, colorNum, 0.6);

                counts.forEach((count, i) => {
                    if (count === 0) return;
                    const h = (count / maxCountX) * histHeight; // Use global max for consistent scaling
                    const x = this.config?.xReversed 
                        ? this.plotBounds.x + this.plotBounds.width - (i + 1) * barWidth
                        : this.plotBounds.x + i * barWidth;
                    
                    this.histXGraphics.drawRect(x, yBase - h, barWidth - 1, h);
                });
                this.histXGraphics.endFill();
            });
        }

        // Draw Right Histogram (Y)
        if (this.config.showYHist) {
            const histWidth = 45;
            const barHeight = this.plotBounds.height / bins;
            const xBase = this.plotBounds.x + this.plotBounds.width + 4;

            wellCountsY.forEach((counts, wellId) => {
                const colorHex = wellColorMap.get(wellId) || '#8B5CF6';
                const colorNum = hexToNumber(colorHex);
                this.histYGraphics.beginFill(colorNum, 0.4);
                this.histYGraphics.lineStyle(1, colorNum, 0.6);

                counts.forEach((count, i) => {
                    if (count === 0) return;
                    const w = (count / maxCountY) * histWidth;
                    const y = this.config?.yReversed
                        ? this.plotBounds.y + i * barHeight
                        : this.plotBounds.y + this.plotBounds.height - (i + 1) * barHeight;

                    this.histYGraphics.drawRect(xBase, y, w, barHeight - 1);
                });
                this.histYGraphics.endFill();
            });
        }
    }

    private ensureTexture(): void {
        if (!this.config) {
            return;
        }
        const size = Math.max(2, Math.min(10, this.config.pointSize));
        const shape = this.config.pointShape || 'Circle';
        const borderWidth = this.config.pointBorderWidth ?? 0;
        const borderColor = this.config.pointBorderColor ?? '#000000';

        if (
            size !== this.currentPointSize || 
            shape !== this.currentPointShape ||
            borderWidth !== this.currentPointBorderWidth ||
            borderColor !== this.currentPointBorderColor
        ) {
            this.currentPointSize = size;
            this.currentPointShape = shape;
            this.currentPointBorderWidth = borderWidth;
            this.currentPointBorderColor = borderColor;
            this.pointTexture = this.createShapeTexture(shape, size, borderWidth, borderColor);
            this.spritePool.clear();
            this.wellContainers.forEach((container) => container.removeChildren());
        }
    }

    private drawAxes(): void {
        if (!this.config || !this.viewport) {
            return;
        }
        
        const colors = this.getThemeColors();
        this.app.renderer.background.color = colors.background;

        // Clear everything
        this.gridGraphics.clear();
        this.axisGraphics.clear();
        this.axisGraphics.removeChildren(); // CRITICAL: Stop text labels from stacking every frame

        const { x, y, width, height } = this.plotBounds;
        this.axisGraphics.lineStyle({ width: 1, color: colors.axis, alpha: 0.7 });
        this.axisGraphics.drawRect(x, y, width, height);

        const gridLines = this.config.gridLines || 10;
        const xTicks = this.getTicks(this.viewport.xMin, this.viewport.xMax, this.config.xLog, gridLines);
        const yTicks = this.getTicks(this.viewport.yMin, this.viewport.yMax, this.config.yLog, gridLines);

        const gridColor = this.hexToTint(this.config.gridColor || '#334155');
        const gridOpacity = 0.3;
        const gridWidth = this.config.gridWidth || 1;
        const gridType = this.config.gridType || 'solid';

        if (gridType !== 'none') {
            this.gridGraphics.lineStyle({ width: gridWidth, color: gridColor, alpha: gridOpacity });
            
            xTicks.forEach((tick) => {
                const px = this.xToPixel(tick);
                if (gridType === 'solid') {
                    this.gridGraphics.moveTo(px, y);
                    this.gridGraphics.lineTo(px, y + height);
                } else {
                    const dash = gridType === 'dashed' ? 10 : 2;
                    const gap = gridType === 'dashed' ? 5 : 2;
                    this.drawDashedLine(this.gridGraphics, px, y, px, y + height, dash, gap);
                }
                
                // Visual tick stubs
                this.axisGraphics.moveTo(px, y + height);
                this.axisGraphics.lineTo(px, y + height + 2);
            });

            yTicks.forEach((tick) => {
                const py = this.yToPixel(tick);
                if (gridType === 'solid') {
                    this.gridGraphics.moveTo(x, py);
                    this.gridGraphics.lineTo(x + width, py);
                } else {
                    const dash = gridType === 'dashed' ? 10 : 2;
                    const gap = gridType === 'dashed' ? 5 : 2;
                    this.drawDashedLine(this.gridGraphics, x, py, x + width, py, dash, gap);
                }
                
                // Visual tick stubs
                this.axisGraphics.moveTo(x, py);
                this.axisGraphics.lineTo(x - 2, py);
            });
        }

        // X Ticks & Labels
        xTicks.forEach((tick) => {
            const px = this.xToPixel(tick);
            const textStr = Number.isInteger(tick) ? tick.toString() : parseFloat(tick.toPrecision(4)).toString();
            const label = new PIXI.Text(textStr, {
                fontFamily: 'JetBrains Mono',
                fontSize: 10,
                fill: colors.tickLabel,
            });
            label.x = px - label.width / 2;
            label.y = y + height + 4; // Ticks are 2px, so 4px is a nice gap
            this.axisGraphics.addChild(label);
        });

        // Y Ticks & Labels
        yTicks.forEach((tick) => {
            const py = this.yToPixel(tick);
            const textStr = Number.isInteger(tick) ? tick.toString() : parseFloat(tick.toPrecision(4)).toString();
            const label = new PIXI.Text(textStr, {
                fontFamily: 'JetBrains Mono',
                fontSize: 10,
                fill: colors.tickLabel,
            });
            label.x = x - label.width - 6; // Ticks are 2px, so 6px is a nice gap
            label.y = py - label.height / 2;
            this.axisGraphics.addChild(label);
        });

        // X Axis Title
        if (this.config.xCurve) {
            const unit = this.config.xCurve.curveName === 'NEU' ? 'V/V' : (this.config.xCurve.curveName === 'DEN' ? 'G/CC' : 'UNIT');
            const xTitle = new PIXI.Text(`${this.config.xCurve.curveName} (${unit})`.toUpperCase(), {
                fontFamily: 'Inter',
                fontSize: 11,
                fontWeight: '600',
                fill: colors.title,
                letterSpacing: 1,
            });
            xTitle.x = x + width / 2 - xTitle.width / 2;
            xTitle.y = y + height + 35;
            this.axisGraphics.addChild(xTitle);
        }

        // Y Axis Title
        if (this.config.yCurve) {
            const unit = this.config.yCurve.curveName === 'DEN' ? 'G/CC' : (this.config.yCurve.curveName === 'NEU' ? 'V/V' : 'UNIT');
            const yTitle = new PIXI.Text(`${this.config.yCurve.curveName} (${unit})`.toUpperCase(), {
                fontFamily: 'Inter',
                fontSize: 11,
                fontWeight: '600',
                fill: colors.title,
                letterSpacing: 1,
            });
            yTitle.rotation = -Math.PI / 2;
            yTitle.x = x - 45;
            yTitle.y = y + height / 2 + yTitle.width / 2;
            this.axisGraphics.addChild(yTitle);
        }
    }

    private getTicks(min: number, max: number, logScale: boolean, maxTicks: number = 10): number[] {
        if (logScale) {
            const ticks: number[] = [];
            const minValue = Math.max(min, 0.2);
            const maxValue = Math.max(max, 0.2);
            const minDecade = Math.floor(Math.log10(minValue));
            const maxDecade = Math.ceil(Math.log10(maxValue));
            for (let decade = minDecade; decade <= maxDecade; decade += 1) {
                const base = Math.pow(10, decade);
                [0.2, 1, 10].forEach((scale) => {
                    const value = scale * base;
                    if (value >= min && value <= max) {
                        ticks.push(value);
                    }
                });
            }
            return ticks;
        }
        const range = max - min;
        if (range <= 0) {
            return [min];
        }
        
        // Calculate "nice" tick intervals
        const tickSpacing = range / maxTicks;
        const magnitude = Math.pow(10, Math.floor(Math.log10(tickSpacing)));
        const residual = tickSpacing / magnitude;
        let niceStep;
        if (residual > 5) niceStep = 10 * magnitude;
        else if (residual > 2) niceStep = 5 * magnitude;
        else if (residual > 1) niceStep = 2 * magnitude;
        else niceStep = magnitude;

        const niceMin = Math.ceil(min / niceStep) * niceStep;
        const niceMax = Math.floor(max / niceStep) * niceStep;
        
        const ticks: number[] = [];
        for (let t = niceMin; t <= niceMax + 1e-9; t += niceStep) {
            ticks.push(t);
        }
        
        // Ensure at least min/max if the nice step skips too much
        if (ticks.length === 0) return [min, max];
        return ticks;
    }

    private xToPixel(value: number): number {
        if (!this.viewport || !this.config) {
            return 0;
        }
        const { xMin, xMax } = this.viewport;
        const logScale = this.config.xLog;
        const min = logScale ? Math.log10(Math.max(xMin, 1e-6)) : xMin;
        const max = logScale ? Math.log10(Math.max(xMax, 1e-6)) : xMax;
        const v = logScale ? Math.log10(Math.max(value, 1e-6)) : value;
        const ratio = (v - min) / (max - min || 1);
        const adjusted = this.config.xReversed ? 1 - ratio : ratio;
        return this.plotBounds.x + adjusted * this.plotBounds.width;
    }

    private yToPixel(value: number): number {
        if (!this.viewport || !this.config) {
            return 0;
        }
        const { yMin, yMax } = this.viewport;
        const logScale = this.config.yLog;
        const min = logScale ? Math.log10(Math.max(yMin, 1e-6)) : yMin;
        const max = logScale ? Math.log10(Math.max(yMax, 1e-6)) : yMax;
        const v = logScale ? Math.log10(Math.max(value, 1e-6)) : value;
        const ratio = (v - min) / (max - min || 1);
        const adjusted = this.config.yReversed ? ratio : 1 - ratio;
        return this.plotBounds.y + adjusted * this.plotBounds.height;
    }

    private pixelToX(pixel: number): number {
        if (!this.viewport || !this.config) {
            return 0;
        }
        const { xMin, xMax } = this.viewport;
        const ratio = (pixel - this.plotBounds.x) / this.plotBounds.width;
        const adjusted = this.config.xReversed ? 1 - ratio : ratio;

        if (this.config.xLog) {
            const minLog = Math.log10(Math.max(xMin, 1e-6));
            const maxLog = Math.log10(Math.max(xMax, 1e-6));
            return Math.pow(10, minLog + adjusted * (maxLog - minLog));
        }
        return xMin + adjusted * (xMax - xMin);
    }

    private pixelToY(pixel: number): number {
        if (!this.viewport || !this.config) {
            return 0;
        }
        const { yMin, yMax } = this.viewport;
        const ratio = (pixel - this.plotBounds.y) / this.plotBounds.height;
        const adjusted = this.config.yReversed ? ratio : 1 - ratio;

        if (this.config.yLog) {
            const minLog = Math.log10(Math.max(yMin, 1e-6));
            const maxLog = Math.log10(Math.max(yMax, 1e-6));
            return Math.pow(10, minLog + adjusted * (maxLog - minLog));
        }
        return yMin + adjusted * (yMax - yMin);
    }

    private drawPoints(): void {
        if (!this.data || !this.config) {
            return;
        }
        const filterColorMap = new Map<string, string>();
        this.config.filters.forEach((filter) => {
            if (filter.color) {
                filterColorMap.set(filter.filterId, filter.color);
            }
        });

        const wellColorMap = new Map(this.config.datasets.map((ds) => [ds.wellId, ds.color]));
        const visibleWellIds = new Set(this.config.datasets.filter((item) => item.visible).map((item) => item.wellId));

        const groupColorMap = new Map<string, string>();
        (this.config.groups || []).forEach(group => {
            if (!group.visible) return;
            group.depths.forEach(id => {
                groupColorMap.set(id, group.color);
            });
        });

        const pointsByWell = new Map<string, CrossplotPoint[]>();
        this.points.forEach((point) => {
            if (!pointsByWell.has(point.well_id)) {
                pointsByWell.set(point.well_id, []);
            }
            pointsByWell.get(point.well_id)?.push(point);
        });

        this.wellContainers.forEach((container, wellId) => {
            if (!pointsByWell.has(wellId)) {
                container.visible = false;
            }
        });

        this.pointPositions = new Array(this.points.length);
        const pointToIndex = new Map<CrossplotPoint, number>();
        this.points.forEach((p, i) => pointToIndex.set(p, i));
        
        pointsByWell.forEach((points, wellId) => {
            const container = this.getContainer(wellId);
            container.visible = visibleWellIds.has(wellId);
            const sprites = this.spritePool.get(wellId) || [];

            points.forEach((point, index) => {
                if (index >= sprites.length) {
                    const sprite = new PIXI.Sprite(this.pointTexture);
                    sprite.anchor.set(0.5);
                    container.addChild(sprite);
                    sprites.push(sprite);
                    this.spritePool.set(wellId, sprites);
                }

                const sprite = sprites[index];
                sprite.texture = this.pointTexture; // Ensure correct texture if it changed
                const px = this.xToPixel(point.x);
                const py = this.yToPixel(point.y);
                sprite.x = px;
                sprite.y = py;

                // Find global index of this point to store position for selection tools
                const globalIndex = pointToIndex.get(point);
                if (globalIndex !== undefined) {
                    this.pointPositions[globalIndex] = { x: px, y: py };
                }

                const pointId = `${point.well_id}|${point.depth}`;
                const wellColor = wellColorMap.get(wellId) || '#94A3B8';
                const filterColor = this.getFilterColor(point, filterColorMap);
                const baseGroupColor = groupColorMap.get(pointId);
                
                // Real-time grouping override
                let finalGroupColor = baseGroupColor || null;
                if (this.selectedDepths.has(pointId)) {
                    finalGroupColor = this.selectionColorStr;
                } else if (baseGroupColor) {
                    const baseTint = parseInt(baseGroupColor.replace('#', '0x'), 16);
                    if (baseTint === this.selectionHexColor) {
                        // If it's the active category color but not in selection (erased), revert
                        finalGroupColor = null;
                    }
                }

                const { tint, alpha } = this.resolvePointAppearance(point, wellColor, filterColor, finalGroupColor);
                sprite.tint = tint;
                sprite.alpha = alpha;
                sprite.visible = true;
            });

            for (let i = points.length; i < sprites.length; i += 1) {
                sprites[i].visible = false;
            }
        });
    }

    private evaluateLocalFilters(): void {
        if (!this.config || !this.points.length) return;

        const filters = this.config.filters.filter(f => f.enabled);
        if (filters.length === 0) {
            this.points.forEach(p => p.passes_filters = true);
            return;
        }

        const xCurveId = this.config.xCurve?.curveId;
        const yCurveId = this.config.yCurve?.curveId;
        const cCurveId = this.config.colorCurve?.curveId;

        this.points.forEach(point => {
            let passes = true;

            for (const filter of filters) {
                if (filter.type === 'curve_expression') {
                    const filterCurveId = filter.expressionCurveId;
                    
                    // Check if we can evaluate this locally
                    let val: number | null = null;
                    if (filterCurveId === xCurveId) val = point.x;
                    else if (filterCurveId === yCurveId) val = point.y;
                    else if (filterCurveId === cCurveId) val = point.c;

                    if (val !== null) {
                        const conditions = filter.conditions || [];
                        let filterMatched = true;
                        
                        // Evaluate conditions (default to AND between conditions in one filter)
                        for (const cond of conditions) {
                            const { operator, value, value2 } = cond;
                            let condPass = false;
                            
                            if (operator === '<') condPass = val < value;
                            else if (operator === '>') condPass = val > value;
                            else if (operator === '=') condPass = Math.abs(val - value) < 1e-6;
                            else if (operator === '<=') condPass = val <= value;
                            else if (operator === '>=') condPass = val >= value;
                            else if (operator === 'between' && value2 !== undefined) {
                                condPass = val >= value && val <= value2;
                            }

                            if (!condPass) {
                                filterMatched = false;
                                break;
                            }
                        }

                        if (!filterMatched) {
                            passes = false;
                            break;
                        }
                    } else {
                        // Not a local curve, rely on backend baked-in match
                        if (!point.matched_filters.includes(filter.filterId)) {
                            passes = false;
                            break;
                        }
                    }
                } else {
                    // Not a curve expression filter, rely on backend baked-in match
                    if (!point.matched_filters.includes(filter.filterId)) {
                        passes = false;
                        break;
                    }
                }
            }

            point.passes_filters = passes;
        });
    }

    private getFilterColor(point: CrossplotPoint, filterColorMap: Map<string, string>): string | null {
        let color: string | null = null;
        point.matched_filters.forEach((filterId) => {
            const match = filterColorMap.get(filterId);
            if (match) {
                color = match;
            }
        });
        return color;
    }

    private resolvePointAppearance(point: CrossplotPoint, wellColor: string, filterColor: string | null, groupColor: string | null) {
        if (!this.config || !this.data) {
            return { tint: 0x94A3B8, alpha: 1 };
        }
        const filteredAlpha = (this.config.filteredOpacity ?? 10) / 100;
        let alpha = point.passes_filters ? 1 : filteredAlpha;
        let color = wellColor;

        if (groupColor) {
            color = groupColor;
        } else if (filterColor) {
            color = filterColor;
        } else if (this.config.colorBy === 'depth') {
            const min = this.depthRange?.min ?? point.depth;
            const max = this.depthRange?.max ?? point.depth;
            const t = max === min ? 0 : (point.depth - min) / (max - min);
            color = this.interpolateColor('#3B82F6', '#EF4444', t);
        } else if (this.config.colorBy === 'curve' && this.data.c_range && point.c !== null) {
            const min = this.config.colorMin ?? this.data.c_range.min ?? 0;
            const max = this.config.colorMax ?? this.data.c_range.max ?? 1;
            const t = max === min ? 0 : (point.c - min) / (max - min);
            color = this.interpolateColor('#3B82F6', '#EF4444', Math.min(Math.max(t, 0), 1));
            if (point.c < min || point.c > max) {
                alpha = filteredAlpha;
            }
        } else if (this.config.colorBy === 'quality') {
            color = point.passes_filters ? '#10B981' : '#F59E0B';
        }

        return { tint: this.hexToTint(color), alpha };
    }

    private interpolateColor(start: string, end: string, t: number): string {
        const s = this.hexToRgb(start);
        const e = this.hexToRgb(end);
        const r = Math.round(s.r + (e.r - s.r) * t);
        const g = Math.round(s.g + (e.g - s.g) * t);
        const b = Math.round(s.b + (e.b - s.b) * t);
        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
            .toString(16)
            .padStart(2, '0')}`;
    }

    private hexToTint(hex: string): number {
        return parseInt(hex.replace('#', ''), 16);
    }

    private hexToRgb(hex: string): { r: number; g: number; b: number } {
        const value = hex.replace('#', '');
        return {
            r: parseInt(value.substring(0, 2), 16),
            g: parseInt(value.substring(2, 4), 16),
            b: parseInt(value.substring(4, 6), 16),
        };
    }

    private getContainer(wellId: string): PIXI.ParticleContainer {
        let container = this.wellContainers.get(wellId);
        if (!container) {
            container = new PIXI.ParticleContainer(2_000_000, {
                position: true,
                tint: true,
                alpha: true,
                scale: false,
            });
            this.wellContainers.set(wellId, container);
            this.pointsContainer.addChild(container);
        }
        return container;
    }

    private drawMineralLines(lines: MineralLine[]): void {
        this.mineralGraphics.clear();
        lines.forEach((line) => {
            if (line.points.length < 2) {
                return;
            }
            this.mineralGraphics.lineStyle({
                width: 2,
                color: this.hexToTint(line.color),
                alpha: 0.8,
            });
            line.points.forEach((point, index) => {
                const px = this.xToPixel(point.x);
                const py = this.yToPixel(point.y);
                if (index === 0) {
                    this.mineralGraphics.moveTo(px, py);
                } else {
                    this.mineralGraphics.lineTo(px, py);
                }
            });
        });
    }

    private drawTrendlines(trendlines: CrossplotTrendline[]): void {
        this.trendlineGraphics.clear();
        trendlines.forEach((trendline) => {
            if (!trendline.visible || !trendline.curvePoints) {
                return;
            }
            const color = this.hexToTint(trendline.color);
            if (trendline.ciUpper && trendline.ciLower) {
                this.drawCIBand(trendline.ciUpper, trendline.ciLower, color, 0.12);
            }
            this.trendlineGraphics.lineStyle({ width: 2, color, alpha: 0.9 });
            trendline.curvePoints.forEach((point, index) => {
                const px = this.xToPixel(point.x);
                const py = this.yToPixel(point.y);
                if (index === 0) {
                    this.trendlineGraphics.moveTo(px, py);
                } else {
                    this.trendlineGraphics.lineTo(px, py);
                }
            });
        });
    }

    private drawCIBand(upper: { x: number; y: number }[], lower: { x: number; y: number }[], color: number, alpha: number): void {
        const points = [
            ...upper.map((p) => ({ x: this.xToPixel(p.x), y: this.yToPixel(p.y) })),
            ...[...lower].reverse().map((p) => ({ x: this.xToPixel(p.x), y: this.yToPixel(p.y) })),
        ];
        this.trendlineGraphics.beginFill(color, alpha);
        this.trendlineGraphics.drawPolygon(points.flatMap((p) => [p.x, p.y]));
        this.trendlineGraphics.endFill();
    }

    private buildSpatialIndex(): void {
        this.gridBuckets.clear();
        this.pointPositions = [];
        this.points.forEach((point, index) => {
            const px = this.xToPixel(point.x);
            const py = this.yToPixel(point.y);
            this.pointPositions.push({ x: px, y: py });
            const cellX = Math.floor(px / CELL_SIZE);
            const cellY = Math.floor(py / CELL_SIZE);
            const key = `${cellX}:${cellY}`;
            if (!this.gridBuckets.has(key)) {
                this.gridBuckets.set(key, []);
            }
            this.gridBuckets.get(key)?.push(index);
        });
    }

    private handleHover(position: { x: number; y: number }): void {
        const cellX = Math.floor(position.x / CELL_SIZE);
        const cellY = Math.floor(position.y / CELL_SIZE);
        let nearestIndex: number | null = null;
        let nearestDistance = Infinity;

        for (let dx = -1; dx <= 1; dx += 1) {
            for (let dy = -1; dy <= 1; dy += 1) {
                const key = `${cellX + dx}:${cellY + dy}`;
                const indices = this.gridBuckets.get(key);
                if (!indices) {
                    continue;
                }
                indices.forEach((index) => {
                    const point = this.pointPositions[index];
                    const dist = Math.hypot(point.x - position.x, point.y - position.y);
                    if (dist < 12 && dist < nearestDistance) {
                        nearestDistance = dist;
                        nearestIndex = index;
                    }
                });
            }
        }

        if (nearestIndex === null) {
            if (this.hoverIndex !== null) {
                this.hoverIndex = null;
                this.options.onHoverOut?.();
            }
            return;
        }

        if (this.hoverIndex !== nearestIndex) {
            this.hoverIndex = nearestIndex;
            const point = this.points[nearestIndex];
            const screen = this.pointPositions[nearestIndex];
            this.options.onHover?.(point, screen);
        }
    }

    private drawSelectionRect(start: { x: number; y: number }, end: { x: number; y: number }): void {
        const left = Math.min(start.x, end.x);
        const top = Math.min(start.y, end.y);
        const width = Math.abs(end.x - start.x);
        const height = Math.abs(end.y - start.y);
        this.selectionRect.clear();
        this.selectionRect.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.8 });
        this.selectionRect.drawRect(left, top, width, height);
    }

    private applyBoxSelection(start: { x: number; y: number }, end: { x: number; y: number }): void {
        const left = Math.min(start.x, end.x);
        const top = Math.min(start.y, end.y);
        const right = Math.max(start.x, end.x);
        const bottom = Math.max(start.y, end.y);

        const selectedIds: string[] = [];
        this.pointPositions.forEach((pos, index) => {
            if (pos.x >= left && pos.x <= right && pos.y >= top && pos.y <= bottom) {
                const p = this.points[index];
                selectedIds.push(`${p.well_id}|${p.depth}`);
            }
        });

        if (this.selectionAction === 'remove') {
            selectedIds.forEach(id => this.selectedDepths.delete(id));
        } else {
            selectedIds.forEach(id => this.selectedDepths.add(id));
        }
        
        this.renderSelection();
        this.options.onSelectionChange?.(Array.from(this.selectedDepths));
    }

    private applyBrushSelection(pos: { x: number; y: number }): void {
        const selectedIds: string[] = [];
        this.pointPositions.forEach((pPos, index) => {
            const dist = Math.hypot(pPos.x - pos.x, pPos.y - pos.y);
            if (dist <= this.brushRadius) {
                const p = this.points[index];
                selectedIds.push(`${p.well_id}|${p.depth}`);
            }
        });

        if (selectedIds.length > 0) {
            if (this.selectionAction === 'remove') {
                selectedIds.forEach(id => this.selectedDepths.delete(id));
            } else {
                selectedIds.forEach(id => this.selectedDepths.add(id));
            }
            this.renderSelection(); // Use the internal Set
            this.options.onSelectionChange?.(Array.from(this.selectedDepths));
        }
    }

    private applyPolygonSelection(vertices: { x: number; y: number }[]): void {
        if (vertices.length < 3) return;

        const selectedIds: string[] = [];
        this.pointPositions.forEach((pos, index) => {
            if (this.isPointInPolygon(pos, vertices)) {
                const p = this.points[index];
                selectedIds.push(`${p.well_id}|${p.depth}`);
            }
        });

        if (selectedIds.length > 0) {
            if (this.selectionAction === 'remove') {
                selectedIds.forEach(id => this.selectedDepths.delete(id));
            } else {
                selectedIds.forEach(id => this.selectedDepths.add(id));
            }
            this.renderSelection();
            this.options.onSelectionChange?.(Array.from(this.selectedDepths));
        }
    }

    private isPointInPolygon(point: { x: number; y: number }, vs: { x: number; y: number }[]): boolean {
        let inside = false;
        for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
            const xi = vs[i].x, yi = vs[i].y;
            const xj = vs[j].x, yj = vs[j].y;
            const intersect = ((yi > point.y) !== (yj > point.y))
                && (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    public renderSelection(ids?: string[]): void {
        if (ids) {
            this.selectedDepths = new Set(ids);
        }
        
        // Refresh point colors to reflect selection changes in real-time
        this.drawPoints();

        this.selectionGraphics.clear();
        if (this.selectedDepths.size === 0) {
            if (ids) this.options.onSelectionChange?.([]);
            return;
        }

        const currentColor = this.selectionAction === 'remove' ? 0xFF3333 : this.selectionHexColor;
        this.selectionGraphics.lineStyle({ width: 2.0, color: currentColor, alpha: 1.0 });
        
        this.points.forEach((p, index) => {
            const pointId = `${p.well_id}|${p.depth}`;
            if (this.selectedDepths.has(pointId)) {
                const pos = this.pointPositions[index];
                if (pos) {
                    this.selectionGraphics.drawCircle(pos.x, pos.y, this.currentPointSize + 0.5);
                }
            }
        });

        if (ids) {
            this.options.onSelectionChange?.(Array.from(this.selectedDepths));
        }

        this.app.render(); // Ensure real-time update
    }

    public clearSelection(): void {
        this.selectedDepths.clear();
        this.renderSelection();
        this.options.onSelectionChange?.([]);
    }

    private drawPolygonPreview(cursor?: { x: number; y: number }): void {
        this.selectionRect.clear();
        if (this.polygonVertices.length === 0) return;
        
        this.selectionRect.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.8 });
        
        // Highlight start vertex if it's a candidate for closing
        if (this.polygonVertices.length >= 3) {
            const start = this.polygonVertices[0];
            this.selectionRect.beginFill(0xFF0000, 0.3);
            this.selectionRect.drawCircle(start.x, start.y, 8);
            this.selectionRect.endFill();
        }

        this.selectionRect.moveTo(this.polygonVertices[0].x, this.polygonVertices[0].y);
        for (let i = 1; i < this.polygonVertices.length; i++) {
            this.selectionRect.lineTo(this.polygonVertices[i].x, this.polygonVertices[i].y);
        }

        if (cursor) {
            this.selectionRect.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.5 });
            this.selectionRect.lineTo(cursor.x, cursor.y);
        }
    }

    private drawLassoPreview(): void {
        this.drawPolygonPreview();
    }

    private drawBrushCursor(pos: { x: number; y: number }): void {
        this.selectionRect.clear();
        const cursorColor = this.selectionAction === 'remove' ? 0xFF3333 : this.selectionHexColor;
        this.selectionRect.lineStyle({ width: 2, color: cursorColor, alpha: 0.8 }); // Red for eraser
        this.selectionRect.drawCircle(pos.x, pos.y, this.brushRadius);
        this.app.render(); // Force refresh
    }

    private drawDashedLine(g: PIXI.Graphics, x1: number, y1: number, x2: number, y2: number, dash: number, gap: number) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.sqrt(dx * dx + dy * dy);
        const normalX = dx / len;
        const normalY = dy / len;
        let progress = 0;
        while (progress < len) {
            const d = Math.min(dash, len - progress);
            g.moveTo(x1 + progress * normalX, y1 + progress * normalY);
            g.lineTo(x1 + (progress + d) * normalX, y1 + (progress + d) * normalY);
            progress += dash + gap;
        }
    }
}
