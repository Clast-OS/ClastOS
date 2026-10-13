/**
 * Shared scale-direction math for Well Canvas (canvas-engine) and Canvas_1.0.
 *
 * Convention (Product Bible D-120 / section 14.5): every curve carries
 * `scaleMin` / `scaleMax` header limits plus a `scaleReversed` flag.
 * The limits are treated as an unordered range — only the flag controls
 * direction — so the Product Bible storage (`NPHI 0.45 to -0.15 reversed`,
 * `DT 140 to 40 reversed`) and the mathematical storage
 * (`-0.15 to 0.45 reversed`) render identically: the larger value sits at
 * the left edge when reversed, the smaller value when not.
 *
 * Before this helper, both projections applied the `reversed` flag on top
 * of the already-descending `min > max` limits, mirroring NPHI/DT tracks
 * against their own header labels. All forward (value -> ratio), inverse
 * (ratio -> value), header-label and grid-tick call sites must resolve
 * edges through this module instead of branching on operand order ad hoc,
 * so polylines, headers, grids, fill baselines and baseline drags agree.
 */

export interface ScaleEdges {
    /** Value rendered at the left edge of the track. */
    left: number;
    /** Value rendered at the right edge of the track. */
    right: number;
}

const LOG_SAFE_MIN = 1e-10;

/** Unordered range of the header limits (order-insensitive). */
export function resolveScaleRange(scaleMin: number, scaleMax: number): { lo: number; hi: number } {
    return { lo: Math.min(scaleMin, scaleMax), hi: Math.max(scaleMin, scaleMax) };
}

/**
 * Values rendered at the track edges. `scaleReversed` alone decides
 * direction: reversed puts the larger value left (NPHI `0.45 | -0.15`,
 * DT `140 | 40`), unreversed puts the smaller value left
 * (RHOB `1.95 | 2.95`).
 */
export function resolveScaleEdges(scaleMin: number, scaleMax: number, scaleReversed: boolean): ScaleEdges {
    const { lo, hi } = resolveScaleRange(scaleMin, scaleMax);
    return scaleReversed ? { left: hi, right: lo } : { left: lo, right: hi };
}

/**
 * Map a curve value to a 0..1 ratio across the track (0 = left edge,
 * 1 = right edge). Unclamped on purpose — callers apply their own
 * clamping/degenerate-edge behavior.
 */
export function scaleValueToRatio(
    value: number,
    scaleMin: number,
    scaleMax: number,
    scaleType: 'linear' | 'log',
    scaleReversed: boolean,
): number {
    const { lo, hi } = resolveScaleRange(scaleMin, scaleMax);
    let n: number;
    if (scaleType === 'log') {
        const safeMin = Math.max(lo, LOG_SAFE_MIN);
        const safeMax = Math.max(hi, safeMin * 10);
        const safeValue = Math.min(Math.max(value, safeMin), safeMax);
        n = (Math.log10(safeValue) - Math.log10(safeMin)) / (Math.log10(safeMax) - Math.log10(safeMin));
    } else {
        n = (value - lo) / (hi - lo);
    }
    if (scaleReversed) n = 1 - n;
    return n;
}

/**
 * Inverse of `scaleValueToRatio`: map a 0..1 track ratio (0 = left edge)
 * back to a curve value. Used by baseline drags so the dragged value lands
 * on the same scale the polyline is drawn with.
 */
export function scaleRatioToValue(
    ratio01: number,
    scaleMin: number,
    scaleMax: number,
    scaleType: 'linear' | 'log',
    scaleReversed: boolean,
): number {
    let n = Number.isNaN(ratio01) ? 0 : Math.max(0, Math.min(1, ratio01));
    if (scaleReversed) n = 1 - n;
    const { lo, hi } = resolveScaleRange(scaleMin, scaleMax);
    if (scaleType === 'log') {
        const logLo = Math.log10(Math.max(lo, 1e-6));
        const logHi = Math.log10(Math.max(hi, 1e-6));
        return Math.pow(10, logLo + n * (logHi - logLo));
    }
    return lo + n * (hi - lo);
}

/**
 * Fractional grid-tick positions (0..1 across the track) for a log scale,
 * measured from the left edge in rendered space. Linear tracks use fixed
 * symmetric ladders, so only log ticks need scale-aware positions.
 */
export function logTickRatios(scaleMin: number, scaleMax: number, scaleReversed: boolean, minor: boolean): number[] {
    const { lo, hi } = resolveScaleRange(scaleMin, scaleMax);
    const logLo = Math.log10(Math.max(lo, 1e-6));
    const logHi = Math.log10(Math.max(hi, 1e-6));
    if (!(logHi > logLo)) return [];
    const minExp = Math.floor(logLo);
    const maxExp = Math.ceil(logHi);
    const ticks: number[] = [];
    for (let exp = minExp; exp <= maxExp; exp += 1) {
        const mults = minor ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [1];
        for (const mult of mults) {
            const ratio = (Math.log10(mult * Math.pow(10, exp)) - logLo) / (logHi - logLo);
            if (ratio > 0 && ratio < 1) ticks.push(ratio);
        }
    }
    if (scaleReversed) return ticks.map((v) => 1 - v);
    return ticks;
}
