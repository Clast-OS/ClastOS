export function getTicks(min: number, max: number, logScale: boolean, maxTicks: number = 10): number[] {
    if (logScale) {
        const ticks: number[] = [];
        const minValue = Math.max(min, 0.2);
        const maxValue = Math.max(max, 0.2);
        const minDecade = Math.floor(Math.log10(minValue));
        const maxDecade = Math.ceil(Math.log10(maxValue));
        for (let decade = minDecade; decade <= maxDecade; decade += 1) {
            const base = Math.pow(10, decade);
            [0.2, 1, 10].forEach((scale) => {
                const value = scale * base;
                if (value >= min && value <= max) {
                    ticks.push(value);
                }
            });
        }
        return ticks;
    }
    const range = max - min;
    if (range <= 0) {
        return [min];
    }

    const tickSpacing = range / maxTicks;
    const magnitude = Math.pow(10, Math.floor(Math.log10(tickSpacing)));
    const residual = tickSpacing / magnitude;
    let niceStep;
    if (residual > 5) niceStep = 10 * magnitude;
    else if (residual > 2) niceStep = 5 * magnitude;
    else if (residual > 1) niceStep = 2 * magnitude;
    else niceStep = magnitude;

    const niceMin = Math.ceil(min / niceStep) * niceStep;
    const niceMax = Math.floor(max / niceStep) * niceStep;

    const ticks: number[] = [];
    for (let t = niceMin; t <= niceMax + 1e-9; t += niceStep) {
        ticks.push(t);
    }

    if (ticks.length === 0) return [min, max];
    return ticks;
}
