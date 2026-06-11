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
        const endpointPoints = this.config?.userNodeEndpointLines?.flatMap((line) => line.points) ?? [];
        const xBounds = resolveAxisBounds(
            this.config?.xMin ?? null,
            this.config?.xMax ?? null,
            data.x_range.min,
            data.x_range.max,
            endpointPoints.map((point) => point.x),
        );
        const yBounds = resolveAxisBounds(
            this.config?.yMin ?? null,
            this.config?.yMax ?? null,
            data.y_range.min,
            data.y_range.max,
            endpointPoints.map((point) => point.y),
        );
        const { min: xMin, max: xMax } = xBounds;
        const { min: yMin, max: yMax } = yBounds;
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
        const endpointPoints = this.config?.userNodeEndpointLines?.flatMap((line) => line.points) ?? [];
        const xBounds = resolveAxisBounds(
            this.config?.xMin ?? null,
            this.config?.xMax ?? null,
            Math.min(...xs),
            Math.max(...xs),
            endpointPoints.map((point) => point.x),
        );
        const yBounds = resolveAxisBounds(
            this.config?.yMin ?? null,
            this.config?.yMax ?? null,
            Math.min(...ys),
            Math.max(...ys),
            endpointPoints.map((point) => point.y),
        );
        this.viewport = {
            xMin: xBounds.min, xMax: xBounds.max,
            yMin: yBounds.min, yMax: yBounds.max,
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

function resolveAxisBounds(
    configuredMin: number | null,
    configuredMax: number | null,
    dataMin: number | null,
    dataMax: number | null,
    endpointValues: number[],
) {
    const values = [dataMin, dataMax, ...endpointValues]
        .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const rawMin = values.length > 0 ? Math.min(...values) : 0;
    const rawMax = values.length > 0 ? Math.max(...values) : 1;
    let min = configuredMin ?? rawMin;
    let max = configuredMax ?? rawMax;
    const span = Math.abs(max - min);
    const pad = span > 0 ? span * 0.06 : Math.max(Math.abs(min) * 0.06, 1);
    if (configuredMin == null) min -= pad;
    if (configuredMax == null) max += pad;
    return { min, max };
}
