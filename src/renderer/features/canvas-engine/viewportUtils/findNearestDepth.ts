/**
 * Binary-search the sample nearest to the target depth.
 *
 * @param maxDistance optional snap radius in depth units. When the nearest
 * sample is farther away (cursor sitting inside a data gap), returns -1
 * instead of a misleading index. Callers showing values (tooltips, live
 * header readouts) must pass half the curve's gap threshold so the readout
 * agrees with the rendered line, which already breaks at that threshold.
 * Defaults to Infinity (legacy nearest-anywhere behavior).
 */
export const findNearestDepth = (depthArray: number[], targetDepth: number, maxDistance = Number.POSITIVE_INFINITY): number => {
    if (depthArray.length === 0) {
        return -1;
    }

    let low = 0;
    let high = depthArray.length - 1;

    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const midDepth = depthArray[mid];

        if (midDepth === targetDepth) {
            return mid;
        }

        if (midDepth < targetDepth) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    let nearest: number;
    if (low >= depthArray.length) {
        nearest = depthArray.length - 1;
    } else if (high < 0) {
        nearest = 0;
    } else {
        nearest = Math.abs(depthArray[low] - targetDepth) < Math.abs(depthArray[high] - targetDepth)
            ? low
            : high;
    }
    return Math.abs(depthArray[nearest] - targetDepth) <= maxDistance ? nearest : -1;
};
