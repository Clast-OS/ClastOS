import { useShallow } from 'zustand/react/shallow';
import { useCrossplotStore } from '../crossplotStore';
import { useAppStore } from '../../../shared/stores/appStore';
import { PlotCanvasContextMenu } from './PlotCanvasContextMenu';
import { PlotCanvasEmptyState } from './PlotCanvasEmptyState';
import { PlotCanvasLegend } from './PlotCanvasLegend';
import { PlotCanvasToolbar } from './PlotCanvasToolbar';
import { usePlotData } from './usePlotData';
import { usePlotDragDrop } from './usePlotDragDrop';
import { usePlotEngine } from './usePlotEngine';
import { usePlotInteractions } from './usePlotInteractions';

export default function PlotCanvas() {
  const { activeTheme, selectedDepths, selectionSource } = useAppStore(useShallow((s) => ({ activeTheme: s.activeTheme, selectedDepths: s.selectedDepths, selectionSource: s.selectionSource })));
  const { crossplotData, selectionAction, selectionColor, selectionTool, setSelectionAction, setSelectionColor, setSelectionTool, syncCategoricalGroup, updateChart, updateDistributionStats } = useCrossplotStore(useShallow((s) => ({ crossplotData: s.crossplotData, selectionAction: s.selectionAction, selectionColor: s.selectionColor, selectionTool: s.selectionTool, setSelectionAction: s.setSelectionAction, setSelectionColor: s.setSelectionColor, setSelectionTool: s.setSelectionTool, syncCategoricalGroup: s.syncCategoricalGroup, updateChart: s.updateChart, updateDistributionStats: s.updateDistributionStats })));
  const { activeChartId, chart, datasets, loading, noAxes, noWells, showEmpty, waitingForData } = usePlotData();
  const { canvasRef, engineRef } = usePlotEngine({ activeChartId, activeTheme, chart, crossplotData, selectedDepths, selectionAction, selectionColor, selectionSource, selectionTool, setSelectionTool, updateChart, updateDistributionStats });
  const { dragOver, handleDragLeave, handleDragOver, handleDrop } = usePlotDragDrop(activeChartId, chart, updateChart);
  const interactions = usePlotInteractions({ activeChartId, chart, engineRef, selectionAction, selectionColor, selectionTool, setSelectionAction, setSelectionColor, setSelectionTool, syncCategoricalGroup });
  return (
    <div className="flex-1 h-full min-h-0 relative overflow-hidden bg-base">
      <PlotCanvasToolbar handleColorChange={interactions.handleColorChange} handleToolChange={interactions.handleToolChange} selectionAction={selectionAction} selectionColor={selectionColor} selectionTool={selectionTool} showPalette={interactions.showPalette} toggleSelectionAction={interactions.toggleSelectionAction} setShowPalette={interactions.setShowPalette} />
      <PlotCanvasLegend datasets={datasets} show={datasets.length > 0 && !showEmpty} />
      <div ref={canvasRef} className={`absolute inset-0 ${dragOver ? 'ring-2 ring-inset ring-purple-500/50' : ''}`} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop} onContextMenu={interactions.handleContextMenu} />
      {interactions.contextMenu && <PlotCanvasContextMenu contextMenu={interactions.contextMenu} handleToolChange={interactions.handleToolChange} onClearSelection={() => { engineRef.current?.clearSelection(); interactions.setContextMenu(null); }} selectionTool={selectionTool} />}
      <PlotCanvasEmptyState loading={loading} noAxes={noAxes} noWells={noWells} show={showEmpty || loading} waitingForData={waitingForData} />
    </div>
  );
}
