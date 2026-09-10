import { useEffect, useRef } from 'react';

import { CrossplotEngine } from '../../canvas-engine/CrossplotEngine';
import { useAppStore } from '../../../shared/stores/appStore';
import type { CanvasTheme, CrossplotConfig, CrossplotData, CrossplotSelectionTool } from '../types';
import type { ViewportRange } from '../../canvas-engine/ViewportRange';
import { commitUserNodeCrossplotEndpoints, syncUserNodeCrossplotEndpointParams } from '../../user-nodes/userNodeCrossplot';

export function usePlotEngine(params: {
  activeChartId: string | null; activeTheme: CanvasTheme; chart: CrossplotConfig | undefined;
  crossplotData: Map<string, CrossplotData>; selectedDepths: string[]; selectionAction: 'add' | 'remove';
  selectionColor: string; selectionSource: 'crossplot' | 'canvas' | 'agent' | null; selectionTool: CrossplotSelectionTool;
  setSelectionTool: (tool: CrossplotSelectionTool) => void; updateDistributionStats: (chartId: string, stats: { visible: number; filtered: number; outLeft: number; outRight: number; outTop: number; outBottom: number; }) => void;
  updateChart: (chartId: string, updates: Partial<CrossplotConfig>) => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null), engineRef = useRef<CrossplotEngine | null>(null);
  const isDestroyedRef = useRef(false);
  const prevX = useRef<string | null>(null), prevY = useRef<string | null>(null), prevDatasetSig = useRef(''), chartRef = useRef(params.chart), prevRenderedChart = useRef<CrossplotConfig | undefined>(undefined);
  chartRef.current = params.chart;
  useEffect(() => {
    if (!canvasRef.current || engineRef.current) return;
    engineRef.current = new CrossplotEngine(canvasRef.current, {
      onSelectionChange: (ids) => {
        const wellIds = chartRef.current?.datasets.map((dataset) => dataset.wellId) || [];
        if (wellIds.length > 0) useAppStore.getState().setSelection(ids, wellIds[0], 'crossplot');
      },
      onDistributionChange: (stats) => params.activeChartId && params.updateDistributionStats(params.activeChartId, stats),
      onToolChange: params.setSelectionTool,
      onViewportChange: (viewport) => {
        const chart = chartRef.current;
        if (!params.activeChartId || !chart || sameViewport(chart, viewport)) return;
        params.updateChart(params.activeChartId, {
          xMin: viewport.xMin,
          xMax: viewport.xMax,
          yMin: viewport.yMin,
          yMax: viewport.yMax,
        });
      },
      onUserNodeEndpointDrag: (lines) => {
        const chart = chartRef.current;
        if (!params.activeChartId || !chart) return;
        params.updateChart(params.activeChartId, { userNodeEndpointLines: lines });
        syncUserNodeCrossplotEndpointParams({ ...chart, userNodeEndpointLines: lines });
      },
      onUserNodeEndpointCommit: (lines) => {
        const chart = chartRef.current;
        if (!params.activeChartId || !chart) return;
        const next = { ...chart, userNodeEndpointLines: lines };
        params.updateChart(params.activeChartId, { userNodeEndpointLines: lines });
        void commitUserNodeCrossplotEndpoints(next).catch((err) => console.error('[crossplot] endpoint commit failed', err));
      },
    });
    return () => {
      isDestroyedRef.current = true;
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
    };
  }, []);
  useEffect(() => {
    if (isDestroyedRef.current) return;
    const data = params.activeChartId ? params.crossplotData.get(params.activeChartId) : null;
    if (!engineRef.current || !params.activeChartId || !params.chart || !data) return;
    const datasetSig = params.chart.datasets.map((dataset) => dataset.selectionId).join('|');
    const reset = params.chart.xCurve?.curveName !== prevX.current || params.chart.yCurve?.curveName !== prevY.current || datasetSig !== prevDatasetSig.current;
    const preserveViewport = shouldPreserveViewportForChartUpdate(prevRenderedChart.current, params.chart, reset);
    prevX.current = params.chart.xCurve?.curveName || null; prevY.current = params.chart.yCurve?.curveName || null; prevDatasetSig.current = datasetSig;
    prevRenderedChart.current = params.chart;
    engineRef.current.setData(data, params.chart, reset, preserveViewport);
  }, [params.activeChartId, params.activeTheme, params.chart, params.crossplotData]);
  useEffect(() => {
    if (isDestroyedRef.current) return;
    if (!engineRef.current || !params.chart) return;
    if (params.chart.groups.length === 0) engineRef.current.clearPaintingBuffer();
    engineRef.current.refreshPoints(params.chart);
  }, [params.chart?.groups]);
  useEffect(() => {
    if (isDestroyedRef.current) return;
    void engineRef.current?.setTool(params.selectionTool);
  }, [params.selectionTool]);
  useEffect(() => {
    if (isDestroyedRef.current) return;
    void engineRef.current?.setSelectionColor(params.selectionColor);
  }, [params.selectionColor]);
  useEffect(() => {
    if (isDestroyedRef.current) return;
    void engineRef.current?.setSelectionAction(params.selectionAction);
  }, [params.selectionAction]);
  useEffect(() => {
    if (isDestroyedRef.current) return;
    if (engineRef.current && params.selectionSource !== 'crossplot') engineRef.current.renderSelection(params.selectedDepths);
  }, [params.selectedDepths, params.selectionSource]);
  return { canvasRef, engineRef };
}

function sameViewport(chart: CrossplotConfig, viewport: ViewportRange) {
  return close(chart.xMin, viewport.xMin)
    && close(chart.xMax, viewport.xMax)
    && close(chart.yMin, viewport.yMin)
    && close(chart.yMax, viewport.yMax);
}

function close(left: number | null, right: number) {
  return typeof left === 'number' && Math.abs(left - right) < 1e-9;
}

export function shouldPreserveViewportForChartUpdate(previous: CrossplotConfig | undefined, current: CrossplotConfig, reset: boolean) {
  if (reset || !previous?.pickettOverlay || !current.pickettOverlay) return false;
  if (previous.pickettOverlay === current.pickettOverlay) return false;
  return previous.xCurve?.curveId === current.xCurve?.curveId
    && previous.yCurve?.curveId === current.yCurve?.curveId
    && previous.xLog === current.xLog
    && previous.yLog === current.yLog
    && previous.xReversed === current.xReversed
    && previous.yReversed === current.yReversed
    && previous.xMin === current.xMin
    && previous.xMax === current.xMax
    && previous.yMin === current.yMin
    && previous.yMax === current.yMax
    && previous.datasets.map((dataset) => dataset.selectionId).join('|') === current.datasets.map((dataset) => dataset.selectionId).join('|');
}
