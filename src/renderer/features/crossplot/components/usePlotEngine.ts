import { useEffect, useRef } from 'react';

import { CrossplotEngine } from '../../canvas-engine/CrossplotEngine';
import { useAppStore } from '../../../shared/stores/appStore';
import type { CanvasTheme, CrossplotConfig, CrossplotData, CrossplotSelectionTool } from '../types';

export function usePlotEngine(params: {
  activeChartId: string | null; activeTheme: CanvasTheme; chart: CrossplotConfig | undefined;
  crossplotData: Map<string, CrossplotData>; selectedDepths: string[]; selectionAction: 'add' | 'remove';
  selectionColor: string; selectionSource: 'crossplot' | 'canvas' | 'agent' | null; selectionTool: CrossplotSelectionTool;
  setSelectionTool: (tool: CrossplotSelectionTool) => void; updateDistributionStats: (chartId: string, stats: { visible: number; filtered: number; outLeft: number; outRight: number; outTop: number; outBottom: number; }) => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null), engineRef = useRef<CrossplotEngine | null>(null);
  const isDestroyedRef = useRef(false);
  const prevX = useRef<string | null>(null), prevY = useRef<string | null>(null), prevDatasetSig = useRef(''), chartRef = useRef(params.chart);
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
    if (!engineRef.current || !params.activeChartId || !params.chart || !data?.points?.length) return;
    const datasetSig = params.chart.datasets.map((dataset) => dataset.selectionId).join('|');
    const reset = params.chart.xCurve?.curveName !== prevX.current || params.chart.yCurve?.curveName !== prevY.current || datasetSig !== prevDatasetSig.current;
    prevX.current = params.chart.xCurve?.curveName || null; prevY.current = params.chart.yCurve?.curveName || null; prevDatasetSig.current = datasetSig;
    engineRef.current.setData(data, params.chart, reset);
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
