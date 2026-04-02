export const findNearestDepth = (depthArray: number[], targetDepth: number): number => {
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

    if (low >= depthArray.length) {
        return depthArray.length - 1;
    }
    if (high < 0) {
        return 0;
    }

    return Math.abs(depthArray[low] - targetDepth) < Math.abs(depthArray[high] - targetDepth)
        ? low
        : high;
};
