/**
 * PlotCanvas — Pixi.js crossplot canvas with overlay UI.
 * Mouse interaction (pan, zoom, hover, select) handled by
 * CrossplotEngine native DOM listeners. React handles D&D
 * and renders overlay toolbar / color switcher / empty states.
 */

import {
  MousePointer2, SquareDashed, PenTool,
  Database, PlusCircle, ChevronDown,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useCrossplotStore } from '../crossplotStore';
import { CrossplotEngine } from '../../../canvas/CrossplotEngine';
import { useAppStore } from '../../../stores/appStore';
import {
  CURVE_DRAG_MIME, DATASET_DRAG_MIME, WELL_DRAG_MIME,
  type CurveDragPayload, type DatasetDragPayload,
  type WellDragPayload,
} from '../../../canvas/dragPayload';

export default function PlotCanvas() {
  const { activeChartId, charts, crossplotData, updateChart } =
    useCrossplotStore();
  const { activeTheme } = useAppStore();

  const chart = charts.find((c: any) => c.chartId === activeChartId);
  const loading = useCrossplotStore(
    (s: any) => s.crossplotLoading,
  )[activeChartId || ''] || false;

  const canvasRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CrossplotEngine | null>(null);
  const prevX = useRef<string | null>(null);
  const prevY = useRef<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [activeTool, setActiveTool] = useState<
    'pan' | 'box' | 'facies'
  >('pan');

  // ── Engine lifecycle (once) ──────────────────────────
  useEffect(() => {
    if (!canvasRef.current || engineRef.current) return;
    engineRef.current = new CrossplotEngine(canvasRef.current, {
      onSelectionChange: (_count: number) => {
        /* future: selection insight */
      },
    });
    return () => {
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  // ── Push data to engine when store changes ───────────
  useEffect(() => {
    if (!engineRef.current || !activeChartId || !chart) return;
    const data = crossplotData.get(activeChartId);
    if (!data || !data.points?.length) return;
    const xChanged = chart.xCurve?.curveId !== prevX.current;
    const yChanged = chart.yCurve?.curveId !== prevY.current;
    const shouldReset = xChanged || yChanged;
    prevX.current = chart.xCurve?.curveId || null;
    prevY.current = chart.yCurve?.curveId || null;
    engineRef.current.setData(data, chart, shouldReset);
  }, [activeChartId, crossplotData, activeTheme, chart]);

  // ── Drag-and-drop ────────────────────────────────────
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setDragOver(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setDragOver(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setDragOver(false);
    if (!activeChartId || !chart) return;
    const wellRaw = e.dataTransfer.getData(WELL_DRAG_MIME);
    if (wellRaw) {
      const p: WellDragPayload = JSON.parse(wellRaw);
      useCrossplotStore.getState().addDataset(activeChartId, {
        wellId: p.wellId, wellName: p.wellName,
        datasetId: null, datasetName: 'All datasets',
        color: '', visible: true,
      });
      return;
    }
    const dsRaw = e.dataTransfer.getData(DATASET_DRAG_MIME);
    if (dsRaw) {
      const p: DatasetDragPayload = JSON.parse(dsRaw);
      useCrossplotStore.getState().addDataset(activeChartId, {
        wellId: p.wellId, wellName: p.wellName,
        datasetId: p.datasetId, datasetName: p.datasetName,
        color: '', visible: true,
      });
      return;
    }
    const cRaw = e.dataTransfer.getData(CURVE_DRAG_MIME);
    if (cRaw) {
      const p: CurveDragPayload = JSON.parse(cRaw);
      if (!chart.datasets.some(d => d.wellId === p.wellId)) {
        useCrossplotStore.getState().addDataset(activeChartId, {
          wellId: p.wellId, wellName: p.wellName,
          datasetId: null, datasetName: 'All datasets',
          color: '', visible: true,
        });
      }
      const axis = { curveId: p.curveId, curveName: p.curveName };
      if (!chart.xCurve) updateChart(activeChartId, { xCurve: axis });
      else if (!chart.yCurve) updateChart(activeChartId, { yCurve: axis });
    }
  };

  // ── Empty-state flags ────────────────────────────────
  const data = activeChartId
    ? crossplotData.get(activeChartId) : null;
  const noWells = !chart || chart.datasets.length === 0;
  const noAxes = chart && chart.datasets.length > 0 &&
    (!chart.xCurve || !chart.yCurve);
  const hasAxes = chart && chart.xCurve && chart.yCurve;
  const noPoints = hasAxes && (!data || !data.points?.length);
  const showEmpty = noWells || noAxes || noPoints;

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden
                    bg-[#0F1117]">

      {/* Top-left toolbar */}
      <div className="absolute top-4 left-4 z-20 flex items-center
                      gap-1 bg-[#13161E] border border-slate-800
                      rounded-md p-1 shadow-lg">
        {([
          ['pan',    MousePointer2, 'Pan (Hand)'],
          ['box',    SquareDashed,  'Box Select'],
          ['facies', PenTool,       'Facies Picker'],
        ] as const).map(([id, Icon, title]) => (
          <button
            key={id}
            title={title}
            onClick={() => setActiveTool(id as any)}
            className={`p-1.5 rounded transition-colors
              cursor-pointer ${
                activeTool === id
                  ? id === 'facies'
                    ? 'bg-purple-500/20 text-purple-400'
                    : 'bg-slate-800 text-slate-200'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
          >
            <Icon className="w-4 h-4" />
          </button>
        ))}
      </div>

      {/* Top-right COLOR BY */}
      <div className="absolute top-4 right-4 z-20 bg-[#13161E]
                      border border-slate-800 rounded-md p-1
                      shadow-lg flex flex-col">
        <div className="text-[10px] text-slate-500 font-semibold
                        px-2 pt-1 pb-0.5 tracking-wider">
          COLOR BY:
        </div>
        <div className="flex items-center gap-0.5 px-1 pb-1">
          {['well','depth','quality','curve'].map(mode => (
            <button
              key={mode}
              onClick={() => chart && updateChart(
                chart.chartId, { colorBy: mode as any })}
              className={`px-2 py-1 text-xs capitalize rounded
                font-medium transition-colors cursor-pointer ${
                  chart?.colorBy === mode
                    ? 'bg-slate-800 text-slate-200'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
            >
              {mode}
            </button>
          ))}
          <button className="px-2 py-1 text-xs text-slate-400
            hover:text-slate-200 hover:bg-slate-800 rounded
            transition-colors cursor-pointer flex items-center
            gap-1">
            Attr <ChevronDown className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Canvas — ALWAYS in DOM */}
      <div
        ref={canvasRef}
        className={`w-full h-full ${dragOver
          ? 'ring-2 ring-inset ring-blue-500' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      />

      {/* Empty-state / loading overlay */}
      {(showEmpty || loading) && (
        <div className="absolute inset-0 flex items-center
                        justify-center bg-[#0F1117] z-10
                        pointer-events-none">
          {loading ? (
            <div className="text-slate-400 text-sm animate-pulse">
              Loading Crossplot…
            </div>
          ) : (
            <div className="max-w-md flex flex-col items-center
                            text-center">
              {noWells ? (
                <>
                  <Database className="w-12 h-12 text-slate-700
                                       mb-6" />
                  <h2 className="text-xl font-medium text-slate-300
                                 mb-2">
                    Drop a well to begin
                  </h2>
                  <p className="text-sm text-slate-500">
                    Drag wells or curves from the Project Browser.
                  </p>
                </>
              ) : noAxes ? (
                <>
                  <PlusCircle className="w-12 h-12
                    text-purple-500/50 mb-6" />
                  <h2 className="text-xl font-medium text-slate-300
                                 mb-2">
                    Select X and Y axes
                  </h2>
                  <p className="text-sm text-slate-400">
                    Use the search boxes above to choose curves.
                  </p>
                </>
              ) : (
                <>
                  <Database className="w-12 h-12 text-slate-700
                                       mb-6" />
                  <h2 className="text-xl font-medium text-slate-300
                                 mb-2">
                    No data matching filters
                  </h2>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Drag-over indicator */}
      {dragOver && (
        <div className="absolute inset-0 border-2 border-dashed
                        border-blue-500 z-20 pointer-events-none" />
      )}
    </div>
  );
}
