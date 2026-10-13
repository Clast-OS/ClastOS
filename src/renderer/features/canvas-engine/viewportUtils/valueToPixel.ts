import { scaleValueToRatio } from '../scaleMath';

export const valueToPixel = (
    value: number,
    scaleMin: number,
    scaleMax: number,
    trackWidth: number,
    trackX: number,
    scaleType: 'linear' | 'log' = 'linear',
    scaleReversed = false,
): number => {
    if (scaleMax === scaleMin) {
        return trackX;
    }

    // Direction comes from scaleReversed alone (see scaleMath): the header
    // limits are an unordered range, so Bible storage (NPHI 0.45 to -0.15
    // reversed) and mathematical storage (-0.15 to 0.45 reversed) project
    // identically with the larger value at the left edge.
    const normalizedValue = scaleValueToRatio(value, scaleMin, scaleMax, scaleType, scaleReversed);

    const clamped = Math.max(0, Math.min(1, normalizedValue));
    return trackX + clamped * trackWidth;
};
