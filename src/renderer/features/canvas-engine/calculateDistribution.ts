import type { CrossplotPoint } from '../crossplot/types';
import type { ViewportRange } from './crossplotEngineTypes';

export function calculateDistribution(
    points: CrossplotPoint[],
    viewport: ViewportRange,
    config: { datasets: Array<{ wellId: string; visible: boolean }> },
    onDistributionChange?: (stats: { visible: number; filtered: number; outLeft: number; outRight: number; outTop: number; outBottom: number }) => void,
): void {
    if (!onDistributionChange) return;
    const stats = { visible: 0, filtered: 0, outLeft: 0, outRight: 0, outTop: 0, outBottom: 0 };
    const { xMin, xMax, yMin, yMax } = viewport;
    const visible = new Set(config.datasets.filter((d) => d.visible !== false).map((d) => d.wellId));
    points.forEach((p) => {
        if (!visible.has(p.well_id)) return;
        if (p.passes_filters === false) { stats.filtered++; return; }
        if (p.x >= xMin && p.x <= xMax && p.y >= yMin && p.y <= yMax) stats.visible++;
        else { if (p.x < xMin) stats.outLeft++; if (p.x > xMax) stats.outRight++; if (p.y < yMin) stats.outTop++; if (p.y > yMax) stats.outBottom++; }
    });
    onDistributionChange(stats);
}
