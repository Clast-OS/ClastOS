import debounce from 'lodash/debounce';
import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { useAppStore } from '../../../shared/stores/appStore';
import type { CrossplotConfig, CrossplotSelectionTool } from '../types';

export function usePlotInteractions(params: {
  activeChartId: string | null; chart: CrossplotConfig | undefined; engineRef: React.RefObject<{ clearSelection: () => void; renderSelection: (depths: string[]) => void; } | null>;
  selectionAction: 'add' | 'remove'; selectionColor: string; selectionTool: CrossplotSelectionTool;
  setSelectionAction: (action: 'add' | 'remove') => void; setSelectionColor: (color: string) => void;
  setSelectionTool: (tool: CrossplotSelectionTool) => void; syncCategoricalGroup: (chartId: string, color: string, ids: string[]) => void;
}) {
  const { selectedDepths, selectionSource } = useAppStore(useShallow((s) => ({ selectedDepths: s.selectedDepths, selectionSource: s.selectionSource })));
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null), [showPalette, setShowPalette] = useState(false);
  const debouncedSync = useMemo(() => debounce((ids: string[], color: string, chartId: string) => params.syncCategoricalGroup(chartId, color, ids), 400), [params.syncCategoricalGroup]);
  useEffect(() => { if (!contextMenu) return; const close = () => setContextMenu(null); document.addEventListener('click', close); return () => document.removeEventListener('click', close); }, [contextMenu]);
  useEffect(() => { if (selectionSource === 'crossplot' && params.activeChartId && params.selectionTool !== 'pan') debouncedSync(selectedDepths, params.selectionColor, params.activeChartId); }, [debouncedSync, params.activeChartId, params.selectionColor, params.selectionTool, selectedDepths, selectionSource]);
  return {
    contextMenu, setContextMenu, showPalette, setShowPalette,
    handleContextMenu: (event: React.MouseEvent) => { event.preventDefault(); const rect = (event.currentTarget as HTMLElement).getBoundingClientRect(); setContextMenu({ x: event.clientX - rect.left, y: event.clientY - rect.top }); },
    handleToolChange: (tool: CrossplotSelectionTool) => {
      if (params.activeChartId && params.chart && params.selectionTool !== 'pan') params.syncCategoricalGroup(params.activeChartId, params.selectionColor, useAppStore.getState().selectedDepths);
      params.setSelectionTool(tool); setContextMenu(null);
    },
    handleColorChange: (color: string) => {
      if (!params.activeChartId || !params.chart) return void params.setSelectionColor(color);
      const depths = useAppStore.getState().selectedDepths; params.syncCategoricalGroup(params.activeChartId, params.selectionColor, depths); params.setSelectionColor(color);
      const nextGroup = params.chart.groups.find((group) => group.color === color), nextDepths = nextGroup?.depths || [];
      useAppStore.getState().setSelection(nextDepths, '', 'crossplot'); params.engineRef.current?.renderSelection(nextDepths);
    },
    toggleSelectionAction: () => params.setSelectionAction(params.selectionAction === 'remove' ? 'add' : 'remove'),
  };
}
