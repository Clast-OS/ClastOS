/**
 * Depth step above which two consecutive samples are treated as a gap.
 *
 * Wells hold regularly-sampled curves, but computed curves (workflow outputs,
 * user-node predictions) only cover depths where every input feature was
 * valid — the missing stretches are absent rows, not null values. Rendering
 * connects the last point before such a hole straight to the first one after
 * it, drawing a straight line across hundreds of feet of nothing.
 *
 * The threshold is three times the median positive depth step, which stays
 * well above ordinary sampling jitter and below any real logging gap.
 */
export function gapThreshold(depths: arraylike<number>): number {
    const steps: number[] = [];
    for (let i = 1; i < depths.length; i += 1) {
        const step = depths[i] - depths[i - 1];
        if (step > 0) steps.push(step);
    }
    if (steps.length === 0) return Number.POSITIVE_INFINITY;
    steps.sort((a, b) => a - b);
    return 3 * steps[Math.floor(steps.length / 2)];
}

type arraylike<T> = ArrayLike<T>;
