/**
 * PlotCanvas — Pixi.js crossplot canvas with overlay UI.
 * Mouse interaction (pan, zoom, hover, select) handled by
 * CrossplotEngine native DOM listeners. React handles D&D
 * and renders overlay: toolbar, COLOR BY, wells legend,
 * axis labels, and context menu.
 */

import {
  MousePointer2, SquareDashed, Brush, Hexagon, LassoSelect,
  Database, PlusCircle,
  Copy, Download, Settings, Trash2,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useCrossplotStore } from '../crossplotStore';
import { CrossplotEngine } from '../../../canvas/CrossplotEngine';
import { useAppStore } from '../../../stores/appStore';
import {
  DATASET_DRAG_MIME, WELL_DRAG_MIME, CURVE_DRAG_MIME,
  type CurveDragPayload, type DatasetDragPayload,
  type WellDragPayload,
} from '../../../canvas/dragPayload';

/** Default well color palette */
const WELL_COLORS = [
  '#10b981', '#3b82f6', '#f59e0b', '#ef4444',
  '#a855f7', '#06b6d4', '#ec4899', '#84cc16',
];

export default function PlotCanvas() {
  const { activeChartId, charts, crossplotData, updateChart, updateDistributionStats, selectionTool, setSelectionTool } =
    useCrossplotStore();
  const { activeTheme, selectedDepths, selectionSource } = useAppStore();

  const chart = charts.find((c: any) => c.chartId === activeChartId);
  const loading = useCrossplotStore(
    (s: any) => s.crossplotLoading,
  )[activeChartId || ''] || false;

  const canvasRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CrossplotEngine | null>(null);
  const prevX = useRef<string | null>(null);
  const prevY = useRef<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [selectionCount, setSelectionCount] = useState(0);

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [contextMenu]);

  // ── Engine lifecycle (once) ──────────────────────────
  useEffect(() => {
    if (!canvasRef.current || engineRef.current) return;
    engineRef.current = new CrossplotEngine(canvasRef.current, {
      onSelectionChange: (depths: number[]) => {
        setSelectionCount(depths.length);
        // Important: Update global selection in appStore if needed
        const wellIds = chart?.datasets.map(d => d.wellId) || [];
        if (wellIds.length > 0) {
          useAppStore.getState().setSelection(depths, wellIds[0], 'crossplot');
        }
      },
      onDistributionChange: (stats) => {
        if (activeChartId) {
          updateDistributionStats(activeChartId, stats);
        }
      },
      onToolChange: (tool) => {
        setSelectionTool(tool);
      }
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

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setTool(selectionTool);
    }
  }, [selectionTool]);

  // ── Sync global selection to engine ───────────────────
  useEffect(() => {
    if (engineRef.current && selectionSource !== 'crossplot') {
      engineRef.current.renderSelection(selectedDepths);
      setSelectionCount(selectedDepths.length);
    }
  }, [selectedDepths, selectionSource]);

  const handleToolChange = (tool: any) => {
    setSelectionTool(tool);
    setContextMenu(null);
  };

  // ── Context menu via transparent overlay ─────────────
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setContextMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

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
      if (!chart.datasets.some((d: any) => d.wellId === p.wellId)) {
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

  const data = activeChartId ? crossplotData.get(activeChartId) : null;
  const noWells = !chart || chart.datasets.length === 0;
  const noAxes = chart && chart.datasets.length > 0 && (!chart.xCurve || !chart.yCurve);
  const hasAxes = chart && chart.xCurve && chart.yCurve;
  const showEmpty = noWells || noAxes || (!loading && hasAxes && (!data || !data.points?.length));
  const datasets = chart?.datasets || [];

  return (
    <div className="flex-1 h-full min-h-0 relative overflow-hidden bg-[#0F1117]">
      {/* ── Top-left Toolbar ─────────────────────────── */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-1 bg-[#13161E] border border-slate-800 rounded-md p-1 shadow-lg">
        {([
          ['pan', MousePointer2, 'Pan (Hand)'],
          ['box', SquareDashed, 'Box Select'],
          ['brush', Brush, 'Brush Select'],
          ['polygon', Hexagon, 'Polygon Select'],
          ['lasso', LassoSelect, 'Lasso Select'],
        ] as const).map(([id, Icon, title]) => (
          <button key={id} title={title} onClick={() => handleToolChange(id)} className={`p-1.5 rounded transition-colors cursor-pointer ${selectionTool === id ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}>
            <Icon className="w-4 h-4" />
          </button>
        ))}
      </div>

      {/* ── Wells Legend ─────────────────────────────── */}
      {datasets.length > 0 && !showEmpty && (
        <div className="absolute top-4 right-4 z-20 bg-[#13161E]/90 backdrop-blur-sm border border-slate-800 rounded-md p-2 shadow-lg min-w-[120px] pointer-events-none">
          <div className="text-[10px] text-slate-500 font-semibold tracking-wider mb-1 uppercase">Wells</div>
          {datasets.map((ds: any, i: number) => (
            <div key={ds.wellId} className="flex items-center gap-2 text-xs text-slate-300">
              <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: ds.color || WELL_COLORS[i % WELL_COLORS.length] }} />
              <span className="truncate">{ds.wellName || ds.wellId}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Selection Insight ─────────────────────────── */}
      {selectionCount > 0 && (
        <div className="absolute bottom-20 left-4 z-30 bg-purple-900/40 backdrop-blur-md border border-purple-500/50 rounded-lg p-3 shadow-2xl min-w-[180px]">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] text-purple-200 font-bold uppercase tracking-widest">Selection Insight</span>
            <button onClick={() => setSelectionCount(0)} className="text-purple-300 hover:text-white"><Settings className="w-3 h-3" /></button>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300"><span>Points</span><span className="font-mono font-bold text-white">{selectionCount.toLocaleString()}</span></div>
            <div className="flex justify-between text-xs text-slate-300"><span>% of Total</span><span className="font-mono text-purple-300">{( (selectionCount / (data?.total_points || 1)) * 100 ).toFixed(1)}%</span></div>
          </div>
        </div>
      )}

      {/* ── Axis Labels ─────────────────────────────── */}
      {hasAxes && !showEmpty && (
        <>
          <div className="absolute left-2 top-1/2 -translate-y-1/2 -rotate-90 text-[11px] font-bold text-slate-500 tracking-widest pointer-events-none z-30 whitespace-nowrap uppercase">
            {chart?.yCurve?.curveName} <span className="text-slate-600 font-normal ml-1">({chart?.yCurve?.curveName === 'DEN' ? 'G/CC' : chart?.yCurve?.curveName === 'NEU' ? 'V/V' : 'UNIT'})</span>
          </div>
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 text-[11px] font-bold text-slate-500 tracking-widest pointer-events-none z-30 whitespace-nowrap uppercase">
            {chart?.xCurve?.curveName} <span className="text-slate-600 font-normal ml-1">({chart?.xCurve?.curveName === 'NEU' ? 'V/V' : chart?.xCurve?.curveName === 'DEN' ? 'G/CC' : 'UNIT'})</span>
          </div>
        </>
      )}

      {/* ── Canvas Container ─────────────────────────── */}
      <div
        ref={canvasRef}
        className={`absolute inset-0 ${dragOver ? 'ring-2 ring-inset ring-purple-500/50' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onContextMenu={handleContextMenu}
      />

      {/* ── Context Menu ─────────────────────────────── */}
      {contextMenu && (
        <div className="absolute z-50 w-48 bg-[#1A1D27] border border-slate-700 rounded-md shadow-2xl py-1 overflow-hidden" style={{ left: contextMenu.x, top: contextMenu.y }}>
          {([
            { id: 'pan', Icon: MousePointer2, label: 'Pan (Hand)' },
            { id: 'box', Icon: SquareDashed, label: 'Box Select' },
            { id: 'brush', Icon: Brush, label: 'Brush Select' },
            { id: 'polygon', Icon: Hexagon, label: 'Polygon Select' },
            { id: 'lasso', Icon: LassoSelect, label: 'Lasso Select' },
          ] as const).map(({ id, Icon, label }) => (
            <button key={id} className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors cursor-pointer ${selectionTool === id ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`} onClick={() => handleToolChange(id)}><Icon className="w-3.5 h-3.5" /> {label}</button>
          ))}
          <div className="h-px bg-slate-700 my-1" />
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#F87171] hover:bg-red-900/20 transition-colors cursor-pointer" onClick={() => { engineRef.current?.clearSelection(); setContextMenu(null); }}><Trash2 className="w-3.5 h-3.5" /> Clear Selection</button>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"><Copy className="w-3.5 h-3.5" /> Copy Image</button>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"><Download className="w-3.5 h-3.5" /> Export Data</button>
        </div>
      )}

      {/* ── Empty/Loading State ─────────────────────── */}
      {(showEmpty || loading) && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0F1117] z-40 pointer-events-none">
          {loading ? <div className="text-slate-500 text-xs font-mono animate-pulse uppercase tracking-widest">Initializing Engine...</div> :
            <div className="text-center p-8 border border-dashed border-slate-800 rounded-2xl bg-[#13161E]/50">
              {noWells ? <><Database className="w-10 h-10 text-slate-700 mx-auto mb-4" /><p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Drop Wells to Start</p></> :
                noAxes ? <><PlusCircle className="w-10 h-10 text-purple-500/30 mx-auto mb-4" /><p className="text-slate-500 text-xs font-medium uppercase tracking-wider">Configure Axes in Sidebar</p></> :
                <><Database className="w-10 h-10 text-slate-700 mx-auto mb-4" /><p className="text-slate-500 text-xs font-medium uppercase tracking-wider">No points in viewport</p></>}
            </div>}
        </div>
      )}
    </div>
  );
}
