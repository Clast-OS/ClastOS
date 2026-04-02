import type { PlotBounds } from '../crossplotEngineTypes';
import { MARGINS } from '../crossplotEngineTypes';

export function calculatePlotBounds(container: HTMLDivElement): PlotBounds {
    const w = Math.max(container.clientWidth, 1), h = Math.max(container.clientHeight, 1);
    const availW = Math.max(w - MARGINS.left - MARGINS.right, 1), availH = Math.max(h - MARGINS.top - MARGINS.bottom, 1);
    const size = Math.max(Math.min(availW, availH) - 20, 1);
    const x = Math.max(Math.min((w - size) / 2, w - size - MARGINS.right), MARGINS.left);
    const y = Math.max(Math.min((h - size) / 2, h - size - MARGINS.bottom), MARGINS.top);
    return { x, y, width: size, height: size };
}
