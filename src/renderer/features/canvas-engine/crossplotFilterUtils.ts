import type { CrossplotConfig, CrossplotFilter, CrossplotFilterStatus, CrossplotPoint } from '../crossplot/types';

export function evaluateLocalFilters(
    points: CrossplotPoint[],
    config: CrossplotConfig,
    filterStatus?: CrossplotFilterStatus[] | null,
): void {
    const filters = config.filters.filter((f) => f.enabled);
    if (filters.length === 0) {
        points.forEach((p) => { p.passes_filters = true; });
        return;
    }
    const inactiveByWell = inactiveFilterIdsByWell(filterStatus);

    const xCurveId = config.xCurve?.curveId;
    const yCurveId = config.yCurve?.curveId;
    const cCurveId = config.colorCurve?.curveId;

    points.forEach((point) => {
        let passes = true;

        for (const filter of filters) {
            // Filters the backend deactivated for this well pass everything
            // server-side; requiring a match here would empty the histograms
            // while dimmed points stay visible.
            if (inactiveByWell.get(point.well_id)?.has(filter.filterId)) continue;
            // Structurally incomplete filters can never match (the backend
            // deactivates them too): a fresh curve-expression with no curve
            // picked, a formation filter with no formations, and so on.
            if (!isFilterEvaluable(filter, config)) continue;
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
                        else if (operator === '!=') condPass = Math.abs(val - value) >= 1e-6;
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

function inactiveFilterIdsByWell(
    filterStatus?: CrossplotFilterStatus[] | null,
): Map<string, Set<string>> {
    const inactive = new Map<string, Set<string>>();
    (filterStatus ?? []).forEach((status) => {
        if (!status || status.active !== false) return;
        if (!inactive.has(status.well_id)) inactive.set(status.well_id, new Set());
        inactive.get(status.well_id)!.add(status.filter_id);
    });
    return inactive;
}

// Mirrors the backend's deactivation rules (build_filter_expression): a
// filter without a resolvable target can never match, so the backend leaves
// it inactive and its points pass. Evaluating such a filter here as
// "match nothing" would hide every histogram bar while dimmed points stay
// on screen.
function isFilterEvaluable(
    filter: CrossplotFilter,
    config: CrossplotConfig,
): boolean {
    switch (filter.type) {
        case 'depth_range':
            return filter.depthFrom != null && filter.depthTo != null;
        case 'formation':
            return Array.isArray(filter.formationNames) && filter.formationNames.length > 0;
        case 'cluster':
            return !!filter.clusterCurveId && Array.isArray(filter.clusterIds) && filter.clusterIds.length > 0;
        case 'curve_expression': {
            const ref = filter.expressionCurveId
                || (filter.expressionCurveName && filter.expressionCurveName !== 'Select curve...' ? filter.expressionCurveName : '')
                || filter.expressionMeasurement
                || '';
            if (!ref) return false;
            // Expressions over a plotted axis evaluate locally (empty
            // conditions match everything); anything else needs conditions
            // for the backend to build a predicate from.
            if (referencesPlottedAxis(filter, config)) return true;
            return Array.isArray(filter.conditions) && filter.conditions.length > 0;
        }
        default:
            return true;
    }
}

function referencesPlottedAxis(
    filter: CrossplotFilter,
    config: CrossplotConfig,
): boolean {
    const ids = [config.xCurve?.curveId, config.yCurve?.curveId, config.colorCurve?.curveId].filter((id): id is string => !!id);
    const names = [config.xCurve?.curveName, config.yCurve?.curveName, config.colorCurve?.curveName].filter((name): name is string => !!name);
    return (!!filter.expressionCurveId && ids.includes(filter.expressionCurveId))
        || (!!filter.expressionCurveName && filter.expressionCurveName !== 'Select curve...' && names.includes(filter.expressionCurveName));
}
