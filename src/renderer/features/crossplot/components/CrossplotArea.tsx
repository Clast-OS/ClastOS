/* 
 * Agent Analysis:
 * - Designer state: Handled window transitions with `layout`, handled `rightPanelOpen` visibility.
 * - Integration: Extracted `showXHist` and UI state out of here and into `crossplotStore` (via `chart`).
 * - Kept `rightPanelOpen` local and structural `layout` classes logic exactly the same.
 */

import { useState, useEffect } from 'react';
import TabBar from './TabBar';
import PlotCanvas from './PlotCanvas';
import LeftPanel from './LeftPanel';
import RightPanel from './RightPanel';
import BottomBar from './BottomBar';
import { useAppStore } from '../../../shared/stores/appStore';


type CrossplotLayout = 'standalone' | 'split' | 'overlay' | 'floating';

interface CrossplotAreaProps {
  layout?: CrossplotLayout;
  setLayout?: (layout: CrossplotLayout) => void;
  hasSelection?: boolean;
  setHasSelection?: (hasSelection: boolean) => void;
}

export default function CrossplotArea({ layout, setLayout }: CrossplotAreaProps) {
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const selectedDepths = useAppStore((s) => s.selectedDepths);
  
  const hasSelection = selectedDepths && selectedDepths.length > 0;
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (hasSelection) {
      setPulse(true);
      const timer = setTimeout(() => setPulse(false), 1000);
      return () => clearTimeout(timer);
    }
  }, [hasSelection]);

  let containerClasses = "flex flex-col h-full bg-[#0F1117] transition-all duration-300 ease-in-out ";
  if (layout === 'standalone') {
    containerClasses += "w-full";
  } else if (layout === 'split') {
    containerClasses += "w-[50%] lg:w-[45%] border-l border-slate-800 relative";
  } else if (layout === 'overlay') {
    containerClasses += "absolute right-0 top-0 bottom-0 w-[80%] md:w-[60%] shadow-2xl z-40 border-l border-slate-700 bg-[#0F1117]/95 backdrop-blur-sm";
  } else if (layout === 'floating') {
    containerClasses += "absolute right-4 lg:right-8 top-4 lg:top-8 bottom-4 lg:bottom-8 w-[80%] lg:w-[50%] shadow-2xl z-40 border border-slate-700 rounded-lg overflow-hidden";
  }

  return (
    <div className={containerClasses}>
      {layout === 'split' && hasSelection && (
        <div className={`absolute left-0 top-1/4 bottom-1/4 w-0.5 bg-purple-500 z-50 transition-all duration-300 ${pulse ? 'shadow-[0_0_12px_rgba(139,92,246,1)] scale-y-110' : 'shadow-[0_0_8px_rgba(139,92,246,0.5)] scale-y-100'}`}></div>
      )}
      <TabBar layout={layout} setLayout={setLayout} />
      <div className="flex-1 flex flex-row overflow-hidden min-h-0">
        {leftPanelOpen && <LeftPanel />}
        <div className="flex-1 flex flex-col relative min-w-0 h-full">
          <PlotCanvas />
          <BottomBar 
            setLeftPanelOpen={setLeftPanelOpen} 
            leftPanelOpen={leftPanelOpen}
            setRightPanelOpen={setRightPanelOpen} 
            rightPanelOpen={rightPanelOpen} 
          />
        </div>
        {rightPanelOpen && <RightPanel />}
      </div>
    </div>
  );
}
