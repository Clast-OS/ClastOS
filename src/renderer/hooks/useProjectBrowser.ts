import { useShallow } from 'zustand/react/shallow';
import { useCanvasStore } from '../stores/canvasStore';
import { useProjectBrowserState } from './useProjectBrowserState';
import { useProjectBrowserInspectors } from './useProjectBrowserInspectors';

export const useProjectBrowser = () => {
  const state = useProjectBrowserState();
  const { handleCurveInspect, handleDatasetInspect, handleWellInspect } = useProjectBrowserInspectors(state.projectUnit, state.curveMetaCacheRef);
  const { setActiveCanvas } = useCanvasStore(useShallow((s) => ({ setActiveCanvas: s.setActiveCanvas })));
  return { ...state, setActiveCanvas, handleCurveInspect, handleDatasetInspect, handleWellInspect };
};
