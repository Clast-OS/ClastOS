import type { CurveOnTrack } from '../../../canvas-engine/models';
import { mixHex } from './mixHex';

export function resolveReferenceValue(curve: CurveOnTrack) {
    if (Number.isFinite(curve.fill?.referenceValue ?? NaN)) {
        return curve.fill?.referenceValue as number;
    }
    const zeroInRange = curve.scaleMin <= 0 && curve.scaleMax >= 0;
    return zeroInRange ? 0 : curve.scaleMin + (curve.scaleMax - curve.scaleMin) / 2;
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
    let normalized = Math.max(0, Math.min(1, x / trackWidth));
    if (curve.scaleReversed) normalized = 1 - normalized;
    if (curve.scaleType === 'log') {
        const logMin = Math.log10(Math.max(curve.scaleMin, 1e-6));
        const logMax = Math.log10(Math.max(curve.scaleMax, 1e-6));
        return Math.pow(10, logMin + normalized * (logMax - logMin));
    }
    return curve.scaleMin + normalized * (curve.scaleMax - curve.scaleMin);
}
