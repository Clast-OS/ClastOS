import type { CrossplotConfig, CrossplotData } from '../crossplot/types';
import type { PlotBounds, ViewportRange } from './crossplotEngineTypes';
import { MARGINS } from './crossplotEngineTypes';
import { pixelToX, pixelToY } from './crossplotCoordTransform';
import { zoomAxis, panAxis } from './crossplotViewportZoomPan';

export class CrossplotViewport {
    public viewport: ViewportRange | null = null;
    public plotBounds!: PlotBounds;
    public config: CrossplotConfig | null = null;
    private container: HTMLDivElement;

    constructor(container: HTMLDivElement) {
        this.container = container;
        this.plotBounds = this.calculatePlotBounds();
    }

    setConfig(config: CrossplotConfig): void { this.config = config; }
    setPlotBounds(plotBounds: PlotBounds): void { this.plotBounds = plotBounds; }
    getViewport(): ViewportRange | null { return this.viewport; }
    getPlotBounds(): PlotBounds { return this.plotBounds; }

    calculatePlotBounds(): PlotBounds {
        const w = Math.max(this.container.clientWidth, 1);
        const h = Math.max(this.container.clientHeight, 1);
        const aw = Math.max(w - MARGINS.left - MARGINS.right, 1);
        const ah = Math.max(h - MARGINS.top - MARGINS.bottom, 1);
        const size = Math.max(Math.min(aw, ah) - 20, 1);
        let x = Math.max((w - size) / 2, MARGINS.left);
        let y = Math.max((h - size) / 2, MARGINS.top);
        x = Math.min(x, w - size - MARGINS.right);
        y = Math.min(y, h - size - MARGINS.bottom);
        return { x, y, width: size, height: size };
    }

    resetViewport(data: CrossplotData): void {
        const xMin = this.config?.xMin ?? data.x_range.min ?? 0;
        const xMax = this.config?.xMax ?? data.x_range.max ?? 1;
        const yMin = this.config?.yMin ?? data.y_range.min ?? 0;
        const yMax = this.config?.yMax ?? data.y_range.max ?? 1;
        this.viewport = { xMin, xMax, yMin, yMax };
    }

    applyConfigAxisOverrides(): void {
        if (!this.viewport || !this.config) return;
        if (this.config.xMin != null) this.viewport.xMin = this.config.xMin;
        if (this.config.xMax != null) this.viewport.xMax = this.config.xMax;
        if (this.config.yMin != null) this.viewport.yMin = this.config.yMin;
        if (this.config.yMax != null) this.viewport.yMax = this.config.yMax;
    }

    fitToData(points: { x: number; y: number }[]): void {
        const xs = points.map(p => p.x).filter(v => isFinite(v));
        const ys = points.map(p => p.y).filter(v => isFinite(v));
        if (!xs.length || !ys.length) return;
        const xPad = (Math.max(...xs) - Math.min(...xs)) * 0.10;
        const yPad = (Math.max(...ys) - Math.min(...ys)) * 0.10;
        this.viewport = {
            xMin: Math.min(...xs) - xPad, xMax: Math.max(...xs) + xPad,
            yMin: Math.min(...ys) - yPad, yMax: Math.max(...ys) + yPad,
        };
    }

    zoom(factor: number, centerX: number, centerY: number): void {
        if (!this.viewport || !this.config) return;
        const x0 = pixelToX(centerX, this.viewport, this.config.xLog, this.config.xReversed ?? false, this.plotBounds);
        const y0 = pixelToY(centerY, this.viewport, this.config.yLog, this.config.yReversed ?? false, this.plotBounds);
        zoomAxis(this.viewport, this.config, 'x', x0, factor);
        zoomAxis(this.viewport, this.config, 'y', y0, factor);
    }

    pan(dx: number, dy: number): void {
        if (!this.viewport || !this.config) return;
        panAxis(this.viewport, this.config, 'x', dx, this.plotBounds.width);
        panAxis(this.viewport, this.config, 'y', dy, this.plotBounds.height);
    }
}
