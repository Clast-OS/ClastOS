import type { CrossplotConfig, CrossplotPoint } from '../crossplot/types';

export function evaluateLocalFilters(
    points: CrossplotPoint[],
    config: CrossplotConfig,
): void {
    const filters = config.filters.filter((f) => f.enabled);
    if (filters.length === 0) {
        points.forEach((p) => { p.passes_filters = true; });
        return;
    }

    const xCurveId = config.xCurve?.curveId;
    const yCurveId = config.yCurve?.curveId;
    const cCurveId = config.colorCurve?.curveId;

    points.forEach((point) => {
        let passes = true;

        for (const filter of filters) {
            if (filter.type === 'curve_expression') {
                const filterCurveId = filter.expressionCurveId;

                let val: number | null = null;
                if (filterCurveId === xCurveId) val = point.x;
                else if (filterCurveId === yCurveId) val = point.y;
                else if (filterCurveId === cCurveId) val = point.c;

                if (val !== null) {
                    const conditions = filter.conditions || [];
                    let filterMatched = true;

                    for (const cond of conditions) {
                        const { operator, value, value2 } = cond;
                        let condPass = false;

                        if (operator === '<') condPass = val < value;
                        else if (operator === '>') condPass = val > value;
                        else if (operator === '=') condPass = Math.abs(val - value) < 1e-6;
                        else if (operator === '<=') condPass = val <= value;
                        else if (operator === '>=') condPass = val >= value;
                        else if (operator === 'between' && value2 !== undefined) {
                            condPass = val >= value && val <= value2;
                        }

                        if (!condPass) {
                            filterMatched = false;
                            break;
                        }
                    }

                    if (!filterMatched) {
                        passes = false;
                        break;
                    }
                } else {
                    if (!point.matched_filters.includes(filter.filterId)) {
                        passes = false;
                        break;
                    }
                }
            } else {
                if (!point.matched_filters.includes(filter.filterId)) {
                    passes = false;
                    break;
                }
            }
        }

        point.passes_filters = passes;
    });
}
