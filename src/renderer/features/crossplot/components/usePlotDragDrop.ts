import { useState } from 'react';

import {
  CURVE_DRAG_MIME, DATASET_DRAG_MIME, type CurveDragPayload, type DatasetDragPayload, type WellDragPayload, WELL_DRAG_MIME,
} from '../../../shared/types/drag';
import { crossplotDatasetSelectionId } from '../crossplotDatasetSelectionId';
import { useCrossplotStore } from '../crossplotStore';
import type { CrossplotConfig } from '../types';

export function usePlotDragDrop(activeChartId: string | null, chart: CrossplotConfig | undefined, updateChart: (chartId: string, updates: Partial<CrossplotConfig>) => void) {
  const [dragOver, setDragOver] = useState(false);
  const addDataset = (payload: WellDragPayload | DatasetDragPayload) => activeChartId && useCrossplotStore.getState().addDataset(activeChartId, {
    selectionId: crossplotDatasetSelectionId({ datasetId: 'datasetId' in payload ? payload.datasetId : null, wellId: payload.wellId }),
    wellId: payload.wellId,
    wellName: payload.wellName,
    datasetId: 'datasetId' in payload ? payload.datasetId : null,
    datasetName: 'datasetName' in payload ? payload.datasetName : 'All datasets',
    color: '',
    visible: true,
  });
  return {
    dragOver,
    handleDragOver: (event: React.DragEvent) => { event.preventDefault(); event.stopPropagation(); setDragOver(true); },
    handleDragLeave: (event: React.DragEvent) => { event.preventDefault(); event.stopPropagation(); setDragOver(false); },
    handleDrop: (event: React.DragEvent) => {
      event.preventDefault(); event.stopPropagation(); setDragOver(false);
      if (!activeChartId || !chart) return;
      const wellRaw = event.dataTransfer.getData(WELL_DRAG_MIME), datasetRaw = event.dataTransfer.getData(DATASET_DRAG_MIME), curveRaw = event.dataTransfer.getData(CURVE_DRAG_MIME);
      if (wellRaw) return void addDataset(JSON.parse(wellRaw) as WellDragPayload);
      if (datasetRaw) return void addDataset(JSON.parse(datasetRaw) as DatasetDragPayload);
      if (!curveRaw) return;
      const payload = JSON.parse(curveRaw) as CurveDragPayload;
      if (!chart.datasets.some((dataset) => dataset.datasetId === null && dataset.wellId === payload.wellId)) addDataset(payload);
      const axis = { curveId: payload.curveId, curveName: payload.curveName };
      if (!chart.xCurve) updateChart(activeChartId, { xCurve: axis }); else if (!chart.yCurve) updateChart(activeChartId, { yCurve: axis });
    },
  };
}
