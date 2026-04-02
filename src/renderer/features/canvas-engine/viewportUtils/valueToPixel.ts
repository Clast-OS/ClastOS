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

    let normalizedValue: number;

    if (scaleType === 'log') {
        const safeMin = Math.max(scaleMin, 1e-10);
        const safeMax = Math.max(scaleMax, safeMin * 10);
        const safeValue = Math.max(value, safeMin * 0.001);
        const logMin = Math.log10(safeMin);
        const logMax = Math.log10(safeMax);
        const logValue = Math.log10(safeValue);
        normalizedValue = (logValue - logMin) / (logMax - logMin);
    } else {
        normalizedValue = (value - scaleMin) / (scaleMax - scaleMin);
    }

    if (scaleReversed) {
        normalizedValue = 1 - normalizedValue;
    }

    normalizedValue = Math.max(0, Math.min(1, normalizedValue));
    return trackX + normalizedValue * trackWidth;
};
