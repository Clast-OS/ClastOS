import type { CurveOnTrack } from '../../../canvas-engine/models';
import { resolveScaleRange, scaleRatioToValue } from '../../../canvas-engine/scaleMath';
import { mixHex } from './mixHex';

export function resolveReferenceValue(curve: CurveOnTrack) {
    if (Number.isFinite(curve.fill?.referenceValue ?? NaN)) {
        return curve.fill?.referenceValue as number;
    }
    const { lo, hi } = resolveScaleRange(curve.scaleMin, curve.scaleMax);
    const zeroInRange = lo <= 0 && hi >= 0;
    return zeroInRange ? 0 : lo + (hi - lo) / 2;
}

export function resolveReferenceFillDefaults(curve: CurveOnTrack) {
    const fallbackNegative = mixHex(curve.color, 'var(--color-base)', 0.6);
    return {
        color: curve.fill?.color ?? curve.color,
        positiveColor: curve.fill?.positiveColor ?? curve.color,
        negativeColor: curve.fill?.negativeColor ?? fallbackNegative,
        opacity: curve.fill?.opacity ?? 0.2,
    };
}

export function pixelToCurveValue(x: number, curve: CurveOnTrack, trackWidth: number) {
    // Inverse of the shared forward projection (see scaleMath): the pixel
    // fraction is measured from the left edge and un-reversed with the same
    // flag, so a dragged baseline lands on the value the curve shows there.
    if (!(trackWidth > 0)) return curve.scaleMin;
    return scaleRatioToValue(x / trackWidth, curve.scaleMin, curve.scaleMax, curve.scaleType, curve.scaleReversed);
}
