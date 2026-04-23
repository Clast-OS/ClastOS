import * as PIXI from 'pixi.js';
import { DEPTH_TRACK_WIDTH, HEADER_HEIGHT, MINIMAP_WIDTH } from './DepthTrackConstants';

// Standard well-log depth label intervals (ft and m)
const LABEL_INTERVALS_FT = [1, 2, 5, 10, 25, 50, 100, 200, 500, 1000];
const LABEL_INTERVALS_M  = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

// Minimum pixel gap between consecutive major labels (prevents overlap)
const MIN_LABEL_SPACING_PX = 120;
// Minimum pixel gap between minor ticks (skip minor ticks when too dense)
const MIN_MINOR_SPACING_PX = 6;

/** Pick the smallest standard interval such that interval × pixelsPerUnit ≥ MIN_LABEL_SPACING_PX */
function chooseLabelInterval(pixelsPerUnit: number, unitSystem: 'ft' | 'm' | null): number {
    const candidates = unitSystem === 'm' ? LABEL_INTERVALS_M : LABEL_INTERVALS_FT;
    const minInterval = MIN_LABEL_SPACING_PX / Math.max(pixelsPerUnit, 0.0001);
    return candidates.find((i) => i >= minInterval) ?? candidates[candidates.length - 1];
}

export function renderDepthLabels(
    graphics: PIXI.Graphics,
    viewport: { depthFrom: number; depthTo: number; pixelsPerUnit: number },
    canvasHeight: number,
    getLabel: () => PIXI.Text,
    hideUnusedLabels: () => void,
    unitSystem: 'ft' | 'm' | null = null,
) {
    const majorInterval = chooseLabelInterval(viewport.pixelsPerUnit, unitSystem);
    // 5 sub-divisions between major labels (standard well-log convention)
    const minorInterval = majorInterval / 5;
    const majorRatio = 5; // minorInterval × 5 = majorInterval
    const labelAreaWidth = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH; // 72 px usable
    const rightEdge = labelAreaWidth - 4;                     // stop 4 px before minimap

    // --- Minor ticks: 18 px wide on the right side, skipped when too dense ---
    const minorPxSpacing = minorInterval * viewport.pixelsPerUnit;
    if (minorPxSpacing >= MIN_MINOR_SPACING_PX) {
        const minorStartIndex = Math.ceil(viewport.depthFrom / minorInterval);
        const minorEndIndex   = Math.floor(viewport.depthTo   / minorInterval);
        graphics.lineStyle(1, 0x2E4B6A, 1);
        for (let i = minorStartIndex; i <= minorEndIndex; i++) {
            if (i % majorRatio === 0) continue; // skip positions that are also major ticks
            const depth = i * minorInterval;
            const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
            if (y <= HEADER_HEIGHT || y >= canvasHeight) continue;
            // Short dash on the right — same side as major ticks, half the length
            graphics.moveTo(rightEdge - 18, y);
            graphics.lineTo(rightEdge, y);
        }
    }

    // --- Major ticks: full-width line behind the label, label renders on top ---
    const majorStartIndex = Math.ceil(viewport.depthFrom / majorInterval);
    const majorEndIndex   = Math.floor(viewport.depthTo   / majorInterval);
    graphics.lineStyle(1, 0x3D5A7A, 1);
    for (let i = majorStartIndex; i <= majorEndIndex; i++) {
        const depth = i * majorInterval;
        const y = HEADER_HEIGHT + (depth - viewport.depthFrom) * viewport.pixelsPerUnit;
        if (y <= HEADER_HEIGHT || y >= canvasHeight) continue;
        // Extend from near left edge to right edge; the floating label (higher z-order)
        // renders on top, creating the reference ruler appearance.
        graphics.moveTo(4, y);
        graphics.lineTo(rightEdge, y);
        const label = getLabel();
        label.text = depth.toFixed(0);
        label.x = Math.max(0, (labelAreaWidth - label.width) / 2);
        label.y = y - 7; // vertically centre label on tick line (~14 px tall text)
    }

    hideUnusedLabels();
}
