/* 
 * Agent Analysis:
 * - Designer state: Used hardcoded points, synthetic scatterplot, `canvasRef` sizing.
 * - Integration: Renders `CrossplotEngine` via a ref div. Reads `data` and `chart` config from `analysisStore`.
 * - Event flow: Sizing handled by `ResizeObserver` inside `CrossplotEngine`. Hook triggers `.setData()`.
 */

import { MousePointer2, SquareDashed, PenTool, Database, Copy, Download, Share2, ChevronDown, PlusCircle } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useCrossplotStore } from '../crossplotStore';
import { CrossplotEngine } from '../../../canvas/CrossplotEngine';
import { useAppStore } from '../../../stores/appStore';
import { CURVE_DRAG_MIME, DATASET_DRAG_MIME, WELL_DRAG_MIME, type CurveDragPayload, type DatasetDragPayload, type WellDragPayload } from '../../../canvas/dragPayload';

export default function PlotCanvas() {
  const { activeChartId, charts, crossplotData, updateChart } = useCrossplotStore();
  const { activeTheme } = useAppStore();
  
  const chart = charts.find((c: any) => c.chartId === activeChartId);
  const loading = useCrossplotStore((s: any) => s.crossplotLoading)[activeChartId || ''] || false;
  
  const canvasRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CrossplotEngine | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<any | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number, y: number } | null>(null);
  
  const prevX = useRef<string | null>(null);
  const prevY = useRef<string | null>(null);

  const [contextMenu, setContextMenu] = useState<{ x: number, y: number } | null>(null);
  const [activeTool, setActiveTool] = useState<'pan' | 'box' | 'facies'>('pan');
  const [dragOver, setDragOver] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const cursorClass = activeTool === 'pan'
    ? (isPanning ? 'cursor-grabbing' : 'cursor-grab')
    : 'cursor-crosshair';

  useEffect(() => {
    const handleClickOutside = () => {
      if (contextMenu) setContextMenu(null);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [contextMenu]);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      setContextMenu({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      });
    }
  };

  const handleToolChange = (tool: 'pan' | 'box' | 'facies') => {
    setActiveTool(tool);
    setContextMenu(null);
    // In actual implementation, signal tool change to the Engine or Store
  };

  useEffect(() => {
    if (!canvasRef.current || engineRef.current) return;

    engineRef.current = new CrossplotEngine(canvasRef.current, {
      onSelectionChange: (_count: number) => {
        // Wiring dummy selection output
      },
      onHover: (point, screen) => {
        setHoveredPoint(point);
        setTooltipPos(screen);
      },
      onHoverOut: () => {
        setHoveredPoint(null);
        setTooltipPos(null);
      }
    });

    return () => {
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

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

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
    };
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);

    if (!activeChartId || !chart) return;

    // 1. Handle Wells
    const wellData = e.dataTransfer.getData(WELL_DRAG_MIME);
    if (wellData) {
      const payload: WellDragPayload = JSON.parse(wellData);
      useCrossplotStore.getState().addDataset(activeChartId, {
        wellId: payload.wellId,
        wellName: payload.wellName,
        datasetId: null,
        datasetName: 'All datasets',
        color: '', // Store will pick from palette
        visible: true
      });
      return;
    }

    // 2. Handle Datasets
    const datasetData = e.dataTransfer.getData(DATASET_DRAG_MIME);
    if (datasetData) {
      const payload: DatasetDragPayload = JSON.parse(datasetData);
      useCrossplotStore.getState().addDataset(activeChartId, {
        wellId: payload.wellId,
        wellName: payload.wellName,
        datasetId: payload.datasetId,
        datasetName: payload.datasetName,
        color: '', 
        visible: true
      });
      return;
    }

    // 3. Handle Curves
    const curveData = e.dataTransfer.getData(CURVE_DRAG_MIME);
    if (curveData) {
      const payload: CurveDragPayload = JSON.parse(curveData);
      
      // Ensure the well is in the chart automatically if a curve is dropped
      const wellExists = chart.datasets.some(d => d.wellId === payload.wellId);
      if (!wellExists) {
        useCrossplotStore.getState().addDataset(activeChartId, {
          wellId: payload.wellId,
          wellName: payload.wellName,
          datasetId: null,
          datasetName: 'All datasets',
          color: '',
          visible: true
        });
      }

      const axisConfig = { curveId: payload.curveId, curveName: payload.curveName };

      if (!chart.xCurve) {
        updateChart(activeChartId, { xCurve: axisConfig });
      } else if (!chart.yCurve) {
        updateChart(activeChartId, { yCurve: axisConfig });
      } else {
        // Already have X and Y
        console.log('X and Y already set. Ignoring drop.');
      }
      return;
    }
  };

  const data = activeChartId ? crossplotData.get(activeChartId) : null;
  const noWells = !chart || chart.datasets.length === 0;
  const noAxes = chart && chart.datasets.length > 0 && (!chart.xCurve || !chart.yCurve);
  const noPoints = chart && chart.datasets.length > 0 && chart.xCurve && chart.yCurve && (!data || data.points.length === 0);
  const showEmptyState = noWells || noAxes || noPoints;

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden bg-[#0F1117]">
      {/* Context Menu */}
      {contextMenu && (
        <div 
          className="absolute z-50 w-48 bg-[#1A1D27] border border-slate-700 rounded-md shadow-2xl py-1"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <button 
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors cursor-pointer ${activeTool === 'pan' ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
            onClick={() => handleToolChange('pan')}
          >
            <MousePointer2 className="w-3.5 h-3.5" /> Pan (Hand)
          </button>
          <button 
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors cursor-pointer ${activeTool === 'box' ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
            onClick={() => handleToolChange('box')}
          >
            <SquareDashed className="w-3.5 h-3.5" /> Box Select
          </button>
          <button 
            className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors cursor-pointer ${activeTool === 'facies' ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
            onClick={() => handleToolChange('facies')}
          >
            <PenTool className="w-3.5 h-3.5" /> Facies Picker
          </button>
          <div className="h-px bg-slate-700 my-1"></div>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
            <Copy className="w-3.5 h-3.5" /> Copy Image
          </button>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export Data (CSV)
          </button>
          <button className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer">
            <Share2 className="w-3.5 h-3.5" /> Share Plot
          </button>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-1 bg-[#13161E] border border-slate-800 rounded-md p-1 shadow-lg">
        <button 
          className={`p-1.5 rounded transition-colors cursor-pointer ${activeTool === 'pan' ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
          title="Pan (Hand)"
          onClick={() => handleToolChange('pan')}
        >
          <MousePointer2 className="w-4 h-4" />
        </button>
        <button 
          className={`p-1.5 rounded transition-colors cursor-pointer ${activeTool === 'box' ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
          title="Box Select"
          onClick={() => handleToolChange('box')}
        >
          <SquareDashed className="w-4 h-4" />
        </button>
        <button 
          className={`p-1.5 rounded transition-colors cursor-pointer ${activeTool === 'facies' ? 'bg-purple-500/20 text-purple-400' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
          title="Facies Picker"
          onClick={() => handleToolChange('facies')}
        >
          <PenTool className="w-4 h-4" />
        </button>
      </div>

      {/* Color Mode Switcher */}
      <div className="absolute top-4 right-4 z-20 bg-[#13161E] border border-slate-800 rounded-md p-1 shadow-lg flex flex-col">
        <div className="text-[10px] text-slate-500 font-semibold px-2 pt-1 pb-0.5 tracking-wider">COLOR BY:</div>
        <div className="flex items-center gap-0.5 px-1 pb-1">
          {['well', 'depth', 'quality', 'curve'].map(mode => (
            <button 
              key={mode}
              onClick={() => chart && updateChart(chart.chartId, { colorBy: mode as any })}
              className={`px-2 py-1 text-xs capitalize rounded font-medium transition-colors cursor-pointer ${chart?.colorBy === mode ? 'bg-slate-800 text-slate-200' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'}`}
            >
              {mode}
            </button>
          ))}
          <button className="px-2 py-1 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded transition-colors cursor-pointer flex items-center gap-1">Attr <ChevronDown className="w-3 h-3" /></button>
        </div>
      </div>

      <div 
        ref={canvasRef} 
        className={`w-full h-full relative transition-all ${cursorClass} ${dragOver ? 'ring-2 ring-inset ring-blue-500' : ''}`}
        onContextMenu={handleContextMenu}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onMouseDown={() => activeTool === 'pan' && setIsPanning(true)}
        onMouseUp={() => setIsPanning(false)}
        onMouseLeave={() => setIsPanning(false)}
        onDoubleClick={() => engineRef.current?.resetFit()}
      >
        {/* Empty State / Loading Overlay */}
        {(showEmptyState || loading) && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0F1117] z-10 p-8 pointer-events-none">
             {loading ? (
               <div className="text-slate-400 text-sm font-medium animate-pulse">Loading Crossplot...</div>
             ) : (
                <div className="max-w-md w-full flex flex-col items-center text-center">
                  {noWells ? (
                    <>
                      <Database className="w-12 h-12 text-slate-700 mb-6" />
                      <h2 className="text-xl font-medium text-slate-300 mb-2">Drop a well to begin</h2>
                      <div className="w-full h-px bg-slate-800 mb-8"></div>
                      <p className="text-sm text-slate-500 mb-4">Please assign wells from the Project Browser or use the Data panel to start your analysis.</p>
                    </>
                  ) : noAxes ? (
                    <>
                      <PlusCircle className="w-12 h-12 text-purple-500/50 mb-6" />
                      <h2 className="text-xl font-medium text-slate-300 mb-2">Select X and Y axes to view the crossplot</h2>
                      <div className="w-full h-px bg-slate-800 mb-4"></div>
                      <p className="text-sm text-slate-400">Use the search boxes above to choose curves</p>
                    </>
                  ) : (
                    <>
                      <Database className="w-12 h-12 text-slate-700 mb-6" />
                      <h2 className="text-xl font-medium text-slate-300 mb-2">No data matching filters</h2>
                      <div className="w-full h-px bg-slate-800 mb-4"></div>
                      <p className="text-sm text-slate-500">The current depth range or curve filters returned no valid points.</p>
                    </>
                  )}
                </div>
             )}

             {dragOver && (
               <div className="absolute inset-0 border-2 border-dashed border-blue-500 z-20 pointer-events-none" />
             )}
          </div>
        )}

        {/* Tooltip */}
        {hoveredPoint && tooltipPos && (
          <div 
            className="absolute z-50 bg-[#1A1D27] border border-slate-700 rounded p-2 text-[10px] text-slate-300 shadow-2xl pointer-events-none"
            style={{ 
              left: tooltipPos.x + 12, 
              top: tooltipPos.y - 40,
              transform: 'translateY(-50%)' 
            }}
          >
            <div className="font-semibold text-slate-100 mb-1">{hoveredPoint.well_id}</div>
            <div className="flex flex-col gap-0.5 font-mono">
              <div className="flex justify-between gap-4">
                <span>{chart?.xCurve?.curveName || 'X'}:</span>
                <span className="text-blue-400">{hoveredPoint.x.toFixed(3)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span>{chart?.yCurve?.curveName || 'Y'}:</span>
                <span className="text-orange-400">{hoveredPoint.y.toFixed(3)}</span>
              </div>
              <div className="mt-1 pt-1 border-t border-slate-800 text-slate-500">
                Depth: {hoveredPoint.depth.toFixed(2)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
