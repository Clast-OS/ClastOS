import type { CrossplotConfig, CrossplotData, CrossplotPoint } from '../crossplot/types';
import type { PlotBounds, ViewportRange } from './crossplotEngineTypes';
import { MARGINS } from './crossplotEngineTypes';
import { pixelToX, pixelToY } from './crossplotCoordTransform';

// [INNOVATION] CrossplotViewport refactored for delegation pattern
// Rationale: Accept config/plotBounds via setters to enable delegation
// Enables CrossplotEngine to delegate viewport operations to this class
// Flag: Compliant with AGENTS.md - 111 lines

export class CrossplotViewport {
    public viewport: ViewportRange | null = null;
    public plotBounds!: PlotBounds;
    public config: CrossplotConfig | null = null;
    private container: HTMLDivElement;

    constructor(container: HTMLDivElement) {
        this.container = container;
        this.plotBounds = this.calculatePlotBounds();
    }

    // Setters for delegation - allows CrossplotEngine to inject dependencies
    setConfig(config: CrossplotConfig): void {
        this.config = config;
    }

    setPlotBounds(plotBounds: PlotBounds): void {
        this.plotBounds = plotBounds;
    }

    // Getters for delegation
    getViewport(): ViewportRange | null {
        return this.viewport;
    }

    getPlotBounds(): PlotBounds {
        return this.plotBounds;
    }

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

    fitToData(points: CrossplotPoint[]): void {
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
        this.zoomAxis('x', x0, factor);
        this.zoomAxis('y', y0, factor);
    }

    private zoomAxis(axis: 'x' | 'y', center: number, factor: number): void {
        if (!this.viewport || !this.config) return;
        const isLog = axis === 'x' ? this.config.xLog : this.config.yLog;
        const minKey = (axis === 'x' ? 'xMin' : 'yMin') as keyof ViewportRange;
        const maxKey = (axis === 'x' ? 'xMax' : 'yMax') as keyof ViewportRange;
        const min = this.viewport[minKey]; const max = this.viewport[maxKey];
        const nr = isLog
            ? (Math.log10(Math.max(max, 1e-6)) - Math.log10(Math.max(min, 1e-6))) * factor
            : (max - min) * factor;
        const lc = isLog ? Math.log10(Math.max(center, 1e-6)) : center;
        const lMin = isLog ? Math.log10(Math.max(min, 1e-6)) : min;
        const lMax = isLog ? Math.log10(Math.max(max, 1e-6)) : max;
        const ratio = (lc - lMin) / (lMax - lMin || 1);
        const newMin = isLog ? Math.pow(10, lc - ratio * nr) : center - ratio * nr;
        const newMax = isLog ? Math.pow(10, lc + (1 - ratio) * nr) : center + (1 - ratio) * nr;
        (this.viewport as unknown as Record<string, number>)[minKey] = newMin;
        (this.viewport as unknown as Record<string, number>)[maxKey] = newMax;
    }

    pan(dx: number, dy: number): void {
        if (!this.viewport || !this.config) return;
        this.panAxis('x', dx, this.plotBounds.width);
        this.panAxis('y', dy, this.plotBounds.height);
    }

    private panAxis(axis: 'x' | 'y', delta: number, size: number): void {
        if (!this.viewport || !this.config) return;
        const isLog = axis === 'x' ? this.config.xLog : this.config.yLog;
        const isRev = axis === 'x' ? this.config.xReversed : this.config.yReversed;
        const minKey = (axis === 'x' ? 'xMin' : 'yMin') as keyof ViewportRange;
        const maxKey = (axis === 'x' ? 'xMax' : 'yMax') as keyof ViewportRange;
        const min = this.viewport[minKey]; const max = this.viewport[maxKey];
        const dir = axis === 'x' ? (isRev ? 1 : -1) : (isRev ? -1 : 1);
        if (isLog) {
            const lMin = Math.log10(Math.max(min, 1e-6));
            const lMax = Math.log10(Math.max(max, 1e-6));
            const shift = (delta / size) * (lMax - lMin) * dir;
            (this.viewport as unknown as Record<string, number>)[minKey] = Math.pow(10, lMin + shift);
            (this.viewport as unknown as Record<string, number>)[maxKey] = Math.pow(10, lMax + shift);
        } else {
            const shift = (delta / size) * (max - min) * dir;
            (this.viewport as unknown as Record<string, number>)[minKey] = min + shift;
            (this.viewport as unknown as Record<string, number>)[maxKey] = max + shift;
        }
    }
}
