import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { fetchBackendJson } from '../../../../lib/backendClient';
import { useAppStore } from '../../../../shared/stores/appStore';
import { crossplotZoneSelection } from '../../crossplotZoneSelection';
import { useCrossplotStore } from '../../crossplotStore';
import { selectedCrossplotIds } from '../../selectedCrossplotIds';
import type { CrossplotConfig, CrossplotTrendline } from '../../types';

import { getById } from '../../trendlines';
import type { TrendlineResponse } from './TrendlinesPanel.types';

export function useTrendlineAdder(activeChartId: string, chart: CrossplotConfig) {
  const selectedDepths = useAppStore((s) => s.selectedDepths);
  const { addGroup, addTrendline } = useCrossplotStore(useShallow((s) => ({ addGroup: s.addGroup, addTrendline: s.addTrendline })));
  const [applyToSelection, setApplyToSelection] = useState<'all' | 'filtered' | 'selection' | string>('all'), [showApplyToOptions, setShowApplyToOptions] = useState(false), [showOptions, setShowOptions] = useState(false), [trendlineBusy, setTrendlineBusy] = useState<string | null>(null);
  const resolveDepths = () => applyToSelection === 'selection' ? selectedDepths : chart.groups.find((group) => group.groupId === applyToSelection)?.depths;
  return {
    applyToSelection, selectedDepths, setApplyToSelection, setShowApplyToOptions, setShowOptions, showApplyToOptions, showOptions, trendlineBusy,
    handleAddTrendline: async (kind: string) => {
      if (!chart.xCurve || !chart.yCurve) return;
      const definition = getById(kind);
      if (!definition) return;
      const activeDepths = resolveDepths(), isMl = ['random_forest', 'gaussian_process', 'gradient_boosting'].includes(kind);
      const ids = selectedCrossplotIds(chart.datasets);
      const zoneSelection = crossplotZoneSelection(chart);
      if (applyToSelection === 'selection' && selectedDepths.length === 0) return void console.warn('No points selected for "Current Selection" trendline');
      setTrendlineBusy(kind); setShowOptions(false);
      try {
        const payload = isMl ? { well_ids: ids.wellIds, dataset_ids: ids.datasetIds, x_curve: chart.xCurve.curveName, y_curve: chart.yCurve.curveName, filters: chart.filters, apply_to: applyToSelection === 'filtered' ? 'filtered' : applyToSelection === 'selection' ? 'selection' : 'all', depths: activeDepths, zone_dataset_name: zoneSelection.zoneDatasetName, zone_names: zoneSelection.zoneNames, algorithm: kind, hyperparameters: definition.hyperparameters || {}, cross_validate: true, cv_folds: 5, save_as_workflow_node: definition.saveAsWorkflowNode || false } : { well_ids: ids.wellIds, dataset_ids: ids.datasetIds, x_curve: chart.xCurve.curveName, y_curve: chart.yCurve.curveName, trendline_type: definition.trendlineType || kind, degree: definition.degree, filters: chart.filters, apply_to: applyToSelection === 'filtered' ? 'filtered' : applyToSelection === 'selection' ? 'selection' : 'all', depths: activeDepths, zone_dataset_name: zoneSelection.zoneDatasetName, zone_names: zoneSelection.zoneNames, confidence_interval: definition.confidenceInterval || 0.0 };
        const response = await fetchBackendJson<TrendlineResponse>(isMl ? '/crossplot/trendline/ml' : '/crossplot/trendline/classical', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        const trendline: CrossplotTrendline = { trendlineId: response.trendline_id, label: response.equation_str || kind, type: kind, degree: response.degree, applyTo: applyToSelection, visible: true, color: definition.color, r2: response.r2, rmse: response.rmse, cvR2Mean: response.cv_r2_mean ?? null, equationStr: response.equation_str, curvePoints: response.curve_points, ciUpper: response.ci_upper ?? undefined, ciLower: response.ci_lower ?? undefined, workflowInstanceId: response.workflow_instance_id ?? null };
        addTrendline(activeChartId, trendline);
      } catch (error: unknown) {
        console.error(error); alert(error instanceof Error ? error.message : 'Failed to add trendline');
      } finally {
        setTrendlineBusy(null);
      }
    },
    saveSelectionGroup: () => {
      const group = { groupId: `group_${Date.now()}`, name: `Cluster ${chart.groups.length + 1}`, depths: [...selectedDepths], color: useCrossplotStore.getState().selectionColor, visible: true };
      addGroup(activeChartId, group); setApplyToSelection(group.groupId);
    },
  };
}
