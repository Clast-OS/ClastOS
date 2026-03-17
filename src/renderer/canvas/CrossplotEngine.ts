import * as PIXI from 'pixi.js';
import type { CrossplotConfig, CrossplotData, CrossplotPoint, CrossplotTrendline, MineralLine } from '../features/crossplot/types';

interface CrossplotEngineOptions {
    onHover?: (point: CrossplotPoint, screen: { x: number; y: number }) => void;
    onHoverOut?: () => void;
    onSelectionChange?: (count: number) => void;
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

const GRID_COLOR = 0x1E2530;
const AXIS_COLOR = 0x94A3B8;
const TEXT_COLOR = 0xCBD5E1;
const BACKGROUND_COLOR = 0x0F1117;

const MARGINS = {
    left: 90,
    right: 40,
    top: 40,
    bottom: 100,
};

const CELL_SIZE = 50;

export class CrossplotEngine {
    private app: PIXI.Application;
    private container: HTMLDivElement;
    private options: CrossplotEngineOptions;
    private hasAutoFit = false;
    private circleTexture: PIXI.Texture;
    private circleRadius: number;
    private axisGraphics: PIXI.Graphics;
    private gridGraphics: PIXI.Graphics;
    private mineralGraphics: PIXI.Graphics;
    private trendlineGraphics: PIXI.Graphics;
    private selectionGraphics: PIXI.Graphics;
    private plotContainer: PIXI.Container;
    private plotMask: PIXI.Graphics;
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
    private selectionRect: PIXI.Graphics;
    private isPanning = false;
    private isSelecting = false;
    private lastPointer: { x: number; y: number } | null = null;

    constructor(container: HTMLDivElement, options: CrossplotEngineOptions = {}) {
        this.container = container;
        this.options = options;
        this.app = new PIXI.Application({
            width: container.clientWidth,
            height: container.clientHeight,
            backgroundColor: BACKGROUND_COLOR,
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
        this.selectionGraphics = new PIXI.Graphics();
        this.selectionRect = new PIXI.Graphics();

        this.plotBounds = this.calculatePlotBounds();
        this.circleRadius = 3;
        this.circleTexture = this.createCircleTexture(this.circleRadius);

        // Grid and points go inside the masked container
        this.plotContainer.addChild(this.gridGraphics);
        this.plotContainer.addChild(this.mineralGraphics);
        this.plotContainer.addChild(this.trendlineGraphics);
        this.plotContainer.addChild(this.selectionGraphics);
        
        // Add containers to stage
        this.app.stage.addChild(this.plotContainer);
        this.app.stage.addChild(this.plotMask); // Mask must be on stage
        
        // Axes and Selection Rect (marquee) should be ABOVE the mask/points
        this.app.stage.addChild(this.axisGraphics);
        this.app.stage.addChild(this.selectionRect);

        this.updateMask();
        this.setupInteraction();
        this.setupResizeObserver();
    }

    public destroy(): void {
        this.app.destroy(true, { children: true });
    }

    public setData(data: CrossplotData, config: CrossplotConfig, resetViewport = false): void {
        this.data = data;
        this.config = config;
        this.points = data.points;
        if (resetViewport) {
            this.hasAutoFit = false;
        }
        this.render();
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
    }

    private calculatePlotBounds(): PlotBounds {
        const width = Math.max(this.container.clientWidth, 1);
        const height = Math.max(this.container.clientHeight, 1);
        return {
            x: MARGINS.left,
            y: MARGINS.top,
            width: Math.max(width - MARGINS.left - MARGINS.right, 1),
            height: Math.max(height - MARGINS.top - MARGINS.bottom, 1),
        };
    }

    private resetViewport(): void {
        if (!this.data) {
            return;
        }
        const xMin = this.data.x_range.min ?? 0;
        const xMax = this.data.x_range.max ?? 1;
        const yMin = this.data.y_range.min ?? 0;
        const yMax = this.data.y_range.max ?? 1;
        this.viewport = { xMin, xMax, yMin, yMax };
    }

    private createCircleTexture(radius: number): PIXI.Texture {
        const g = new PIXI.Graphics();
        g.beginFill(0xFFFFFF);
        g.drawCircle(0, 0, radius);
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
    }

    private handlePointerDown(event: MouseEvent): void {
        if (!this.viewport) {
            return;
        }
        const view = this.app.view as HTMLCanvasElement;
        const rect = this.container.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        this.lastPointer = { x, y };
        if (event.shiftKey) {
            this.isSelecting = true;
            this.selectionStart = { x, y };
            this.selectionRect.clear();
            view.style.cursor = 'crosshair';
        } else {
            this.isPanning = true;
            view.style.cursor = 'grabbing';
        }
    }

    private handlePointerUp(event: MouseEvent): void {
        const view = this.app.view as HTMLCanvasElement;
        if (this.isSelecting && this.selectionStart) {
            const rect = this.container.getBoundingClientRect();
            const x = event.clientX - rect.left;
            const y = event.clientY - rect.top;
            this.applySelection(this.selectionStart, { x, y });
            this.selectionRect.clear();
        }
        this.isSelecting = false;
        this.isPanning = false;
        this.lastPointer = null;
        view.style.cursor = 'grab';
    }

    private handlePointerMove(event: MouseEvent): void {
        if (!this.viewport) {
            return;
        }
        const rect = this.container.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        if (this.isSelecting && this.selectionStart) {
            this.drawSelectionRect(this.selectionStart, { x, y });
            return;
        }

        if (this.isPanning && this.lastPointer) {
            const dx = x - this.lastPointer.x;
            const dy = y - this.lastPointer.y;
            this.pan(dx, dy);
            this.lastPointer = { x, y };
            return;
        }

        this.handleHover({ x, y });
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
        const factor = event.deltaY > 0 ? 1.15 : 0.87;
        this.zoom(factor, x, y);
    }

    private handleDoubleClick(): void {
        this.resetFit();
    }

    private zoom(factor: number, centerX: number, centerY: number): void {
        if (!this.viewport) {
            return;
        }
        const xCenter = this.pixelToX(centerX);
        const yCenter = this.pixelToY(centerY);
        const xRange = (this.viewport.xMax - this.viewport.xMin) * factor;
        const yRange = (this.viewport.yMax - this.viewport.yMin) * factor;
        this.viewport = {
            xMin: xCenter - xRange / 2,
            xMax: xCenter + xRange / 2,
            yMin: yCenter - yRange / 2,
            yMax: yCenter + yRange / 2,
        };
        this.render();
    }

    private pan(dx: number, dy: number): void {
        if (!this.viewport) {
            return;
        }
        const xDelta = (dx / this.plotBounds.width) * (this.viewport.xMax - this.viewport.xMin);
        const yDelta = (dy / this.plotBounds.height) * (this.viewport.yMax - this.viewport.yMin);
        this.viewport = {
            xMin: this.viewport.xMin - xDelta,
            xMax: this.viewport.xMax - xDelta,
            yMin: this.viewport.yMin + yDelta,
            yMax: this.viewport.yMax + yDelta,
        };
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
        this.drawPoints();
        if (this.config.showMineralLines) {
            this.drawMineralLines(this.data.mineral_lines || []);
        } else {
            this.mineralGraphics.clear();
        }
        this.drawTrendlines(this.config.trendlines || []);
        this.buildSpatialIndex();
    }

    private ensureTexture(): void {
        if (!this.config) {
            return;
        }
        const radius = Math.max(2, Math.min(8, this.config.pointSize));
        if (radius !== this.circleRadius) {
            this.circleRadius = radius;
            this.circleTexture = this.createCircleTexture(radius);
            this.spritePool.clear();
            this.wellContainers.forEach((container) => container.removeChildren());
        }
    }

    private drawAxes(): void {
        if (!this.config || !this.viewport) {
            return;
        }
        this.gridGraphics.clear();
        this.axisGraphics.clear();

        const { x, y, width, height } = this.plotBounds;
        this.axisGraphics.lineStyle({ width: 1, color: AXIS_COLOR, alpha: 0.7 });
        this.axisGraphics.drawRect(x, y, width, height);

        const xTicks = this.getTicks(this.viewport.xMin, this.viewport.xMax, this.config.xLog);
        const yTicks = this.getTicks(this.viewport.yMin, this.viewport.yMax, this.config.yLog);

        this.gridGraphics.lineStyle({ width: 1, color: GRID_COLOR, alpha: 0.3 });
        xTicks.forEach((tick) => {
            const px = this.xToPixel(tick);
            this.gridGraphics.moveTo(px, y);
            this.gridGraphics.lineTo(px, y + height);
            
            // Visual tick stubs
            this.axisGraphics.moveTo(px, y + height);
            this.axisGraphics.lineTo(px, y + height + 6);
        });
        yTicks.forEach((tick) => {
            const py = this.yToPixel(tick);
            this.gridGraphics.moveTo(x, py);
            this.gridGraphics.lineTo(x + width, py);
            
            // Visual tick stubs
            this.axisGraphics.moveTo(x, py);
            this.axisGraphics.lineTo(x - 6, py);
        });

        const labels = this.axisGraphics.children.filter((child) => child instanceof PIXI.Text) as PIXI.Text[];
        labels.forEach((label) => label.destroy());

        xTicks.forEach((tick) => {
            const px = this.xToPixel(tick);
            const label = new PIXI.Text(tick.toPrecision(3), {
                fontFamily: 'JetBrains Mono',
                fontSize: 10,
                fill: TEXT_COLOR,
            });
            label.x = px - label.width / 2;
            label.y = y + height + 6;
            this.axisGraphics.addChild(label);
        });

        yTicks.forEach((tick) => {
            const py = this.yToPixel(tick);
            const label = new PIXI.Text(tick.toPrecision(3), {
                fontFamily: 'JetBrains Mono',
                fontSize: 10,
                fill: TEXT_COLOR,
            });
            label.x = x - label.width - 8;
            label.y = py - label.height / 2;
            this.axisGraphics.addChild(label);
        });
    }

    private getTicks(min: number, max: number, logScale: boolean): number[] {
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
        const step = range / 5;
        return Array.from({ length: 6 }).map((_, idx) => min + idx * step);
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
        const ratio = (pixel - this.plotBounds.x) / this.plotBounds.width;
        const adjusted = this.config.xReversed ? 1 - ratio : ratio;
        const value = this.viewport.xMin + adjusted * (this.viewport.xMax - this.viewport.xMin);
        return value;
    }

    private pixelToY(pixel: number): number {
        if (!this.viewport || !this.config) {
            return 0;
        }
        const ratio = (pixel - this.plotBounds.y) / this.plotBounds.height;
        const adjusted = this.config.yReversed ? ratio : 1 - ratio;
        const value = this.viewport.yMin + adjusted * (this.viewport.yMax - this.viewport.yMin);
        return value;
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

        const wellColorMap = new Map(this.data.wells.map((well) => [well.well_id, well.color_assigned]));
        const visibleWellIds = new Set(this.config.datasets.filter((item) => item.visible).map((item) => item.wellId));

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

        pointsByWell.forEach((points, wellId) => {
            const container = this.getContainer(wellId);
            container.visible = visibleWellIds.has(wellId);
            const sprites = this.spritePool.get(wellId) || [];

            points.forEach((point, index) => {
                if (index >= sprites.length) {
                    const sprite = new PIXI.Sprite(this.circleTexture);
                    sprite.anchor.set(0.5);
                    container.addChild(sprite);
                    sprites.push(sprite);
                    this.spritePool.set(wellId, sprites);
                }

                const sprite = sprites[index];
                sprite.x = this.xToPixel(point.x);
                sprite.y = this.yToPixel(point.y);

                const wellColor = wellColorMap.get(wellId) || '#94A3B8';
                const filterColor = this.getFilterColor(point, filterColorMap);
                const { tint, alpha } = this.resolvePointAppearance(point, wellColor, filterColor);
                sprite.tint = tint;
                sprite.alpha = alpha;
                sprite.visible = true;
            });

            for (let i = points.length; i < sprites.length; i += 1) {
                sprites[i].visible = false;
            }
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

    private resolvePointAppearance(point: CrossplotPoint, wellColor: string, filterColor: string | null) {
        if (!this.config || !this.data) {
            return { tint: 0x94A3B8, alpha: 1 };
        }
        const filteredAlpha = (this.config.filteredOpacity ?? 10) / 100;
        let alpha = point.passes_filters ? 1 : filteredAlpha;
        let color = wellColor;

        if (filterColor) {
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
            this.plotContainer.addChild(container);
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

    private applySelection(start: { x: number; y: number }, end: { x: number; y: number }): void {
        const left = Math.min(start.x, end.x);
        const top = Math.min(start.y, end.y);
        const right = Math.max(start.x, end.x);
        const bottom = Math.max(start.y, end.y);

        const selectedIndices: number[] = [];
        this.pointPositions.forEach((point, index) => {
            if (point.x >= left && point.x <= right && point.y >= top && point.y <= bottom) {
                selectedIndices.push(index);
            }
        });

        this.selectionGraphics.clear();
        this.selectionGraphics.lineStyle({ width: 1, color: 0xFFFFFF, alpha: 0.9 });
        selectedIndices.forEach((index) => {
            const point = this.pointPositions[index];
            this.selectionGraphics.drawCircle(point.x, point.y, this.circleRadius + 2);
        });

        this.options.onSelectionChange?.(selectedIndices.length);
    }
}
