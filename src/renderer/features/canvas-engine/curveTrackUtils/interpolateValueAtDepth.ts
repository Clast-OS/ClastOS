import { isInvalidSample } from './isInvalidSample';

export const interpolateValueAtDepth = (
    depths: number[],
    values: Array<number | null | undefined>,
    targetDepth: number,
): number | null => {
    if (depths.length === 0) {
        return null;
    }
    const ascending = depths[0] <= depths[depths.length - 1];
    const minDepth = ascending ? depths[0] : depths[depths.length - 1];
    const maxDepth = ascending ? depths[depths.length - 1] : depths[0];
    if (targetDepth < minDepth || targetDepth > maxDepth) {
        return null;
    }

    let low = 0;
    let high = depths.length - 1;

    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const midDepth = depths[mid];
        if (midDepth === targetDepth) {
            const exact = values[mid];
            return isInvalidSample(exact) ? null : (exact as number);
        }
        const goRight = ascending ? midDepth < targetDepth : midDepth > targetDepth;
        if (goRight) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    const lowerIndex = Math.max(0, Math.min(high, depths.length - 1));
    const upperIndex = Math.max(0, Math.min(low, depths.length - 1));
    if (lowerIndex === upperIndex) {
        const exact = values[lowerIndex];
        return isInvalidSample(exact) ? null : (exact as number);
    }

    const lowerValue = values[lowerIndex];
    const upperValue = values[upperIndex];
    if (isInvalidSample(lowerValue) || isInvalidSample(upperValue)) {
        return null;
    }

    const lowerDepth = depths[lowerIndex];
    const upperDepth = depths[upperIndex];
    const span = upperDepth - lowerDepth;
    if (span === 0) {
        return lowerValue as number;
    }
    const t = (targetDepth - lowerDepth) / span;
    return (lowerValue as number) + t * ((upperValue as number) - (lowerValue as number));
};
