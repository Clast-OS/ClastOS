import type { CrossplotData, CrossplotFilter } from '../../types';

import { buildFilterLabel } from './filterLabel';

export const createFilter = (type: CrossplotFilter['type'], activeData: CrossplotData | null): CrossplotFilter => {
  const filter: CrossplotFilter = { filterId: crypto.randomUUID(), type, label: '', enabled: true, logic: 'AND', inverted: false, color: null };
  if (type === 'depth_range') { filter.depthFrom = activeData?.points[0]?.depth ?? 0; filter.depthTo = activeData?.points[activeData?.points.length ? activeData.points.length - 1 : 0]?.depth ?? 0; }
  if (type === 'curve_expression') { filter.expressionCurveId = undefined; filter.expressionCurveName = 'Select curve...'; filter.conditions = [{ operator: '<', value: 50, logic: 'AND' }]; filter.label = 'Curve expression'; return filter; }
  filter.label = buildFilterLabel(filter);
  return filter;
};
