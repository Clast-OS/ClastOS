import { useState, useEffect } from 'react';
import TabBar from './TabBar';
import PlotCanvas from './PlotCanvas';
import RightPanel from './RightPanel';
import BottomBar from './BottomBar';

export default function CrossplotArea({ layout, setLayout, hasSelection, setHasSelection, activeTheme, setActiveTheme }: any) {
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [activeState, setActiveState] = useState<'empty' | 'active'>('active');
  const [showXHist, setShowXHist] = useState(true);
  const [showYHist, setShowYHist] = useState(true);
  const [hasY2, setHasY2] = useState(false);
  const [showCoreData, setShowCoreData] = useState(false);
  const [pulse, setPulse] = useState(false);

  // New Display states
  const [pointShape, setPointShape] = useState('Circle');
  const [filteredOpacity, setFilteredOpacity] = useState(15);
  const [pointBorder, setPointBorder] = useState('None');
  const [borderColor, setBorderColor] = useState('Auto');

  const handleSetShowCoreData = (val: boolean) => {
    setShowCoreData(val);
    if (val) setPointShape('Diamond');
  };

  useEffect(() => {
    if (hasSelection) {
      setPulse(true);
      const timer = setTimeout(() => setPulse(false), 1000);
      return () => clearTimeout(timer);
    }
  }, [hasSelection]);

  let containerClasses = "flex flex-col bg-[#0F1117] transition-all duration-300 ease-in-out ";
  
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
      <TabBar activeState={activeState} setActiveState={setActiveState} layout={layout} setLayout={setLayout} />
      <div className="flex-1 flex flex-row overflow-hidden">
        <div className="flex-1 flex flex-col relative min-w-0">
          <PlotCanvas 
            activeState={activeState} 
            showXHist={showXHist} 
            showYHist={showYHist} 
            hasSelection={hasSelection} 
            setHasSelection={setHasSelection} 
            hasY2={hasY2}
            showCoreData={showCoreData}
            pointShape={pointShape}
            filteredOpacity={filteredOpacity}
            pointBorder={pointBorder}
            borderColor={borderColor}
            activeTheme={activeTheme}
          />
          <BottomBar setRightPanelOpen={setRightPanelOpen} rightPanelOpen={rightPanelOpen} activeState={activeState} activeTheme={activeTheme} setActiveTheme={setActiveTheme} />
        </div>
        {rightPanelOpen && (
          <RightPanel 
            showXHist={showXHist} 
            setShowXHist={setShowXHist} 
            showYHist={showYHist} 
            setShowYHist={setShowYHist} 
            hasY2={hasY2}
            setHasY2={setHasY2}
            showCoreData={showCoreData}
            setShowCoreData={handleSetShowCoreData}
            pointShape={pointShape}
            setPointShape={setPointShape}
            filteredOpacity={filteredOpacity}
            setFilteredOpacity={setFilteredOpacity}
            pointBorder={pointBorder}
            setPointBorder={setPointBorder}
            borderColor={borderColor}
            setBorderColor={setBorderColor}
          />
        )}
      </div>
    </div>
  );
}
