import type { CrossplotFilter } from '../../types';

export const buildFilterLabel = (filter: CrossplotFilter) => {
  if (filter.type === 'depth_range' && filter.depthFrom !== undefined && filter.depthTo !== undefined) return `Depth ${filter.depthFrom} - ${filter.depthTo}`;
  if (filter.type === 'formation') return `Formation: ${(filter.formationNames || []).join(', ') || 'Select formation'}`;
  if (filter.type === 'cluster') return `${filter.expressionCurveName || 'Cluster'} ${filter.clusterIds?.join(', ') || ''}`.trim();
  if (filter.type === 'well') return `Well filter (${filter.wellIds?.length || 0})`;
  if (filter.type !== 'curve_expression') return filter.label || 'Filter';
  const curveName = filter.expressionCurveName || 'Curve', conditions = filter.conditions || [];
  if (conditions.length === 0) return curveName;
  return conditions.map((condition) => condition.operator === 'between' ? `${condition.value} < ${curveName} < ${condition.value2}` : `${curveName} ${condition.operator} ${condition.value}`).join(' ');
};
