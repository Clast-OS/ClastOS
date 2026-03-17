import React, { useState, useEffect } from 'react';
import WellCanvasView from './WellCanvasView';
import CrossplotArea from '../features/crossplot/components/CrossplotArea';
import AgentBar from '../features/crossplot/components/AgentBar';
import SelectionInsight from '../features/crossplot/components/SelectionInsight';
import { useCrossplotStore } from '../features/crossplot/crossplotStore';

const AnalysisView: React.FC = () => {
    const [layout, setLayout] = useState<'standalone' | 'split' | 'overlay' | 'floating'>('split');
    const [hasSelection, setHasSelection] = useState(true);
    const { charts, activeChartId, setActiveChart } = useCrossplotStore();

    useEffect(() => {
        if (!activeChartId && charts[0]) {
            setActiveChart(charts[0].chartId);
        }
    }, [activeChartId, charts, setActiveChart]);

    if (charts.length === 0) {
        return (
            <div className="flex-1 h-full bg-[#0D1117] flex items-center justify-center text-[#64748B] font-inter">
                No crossplots yet.
            </div>
        );
    }

    return (
        <div className="flex-1 h-full flex flex-col bg-[#0F1117] text-slate-300 font-sans overflow-hidden relative">
            <div className="flex-1 flex flex-row overflow-hidden relative min-h-0">
                {layout !== 'standalone' && <WellCanvasView />}
                <div className="flex-1 min-w-[300px] h-full relative z-10 min-h-0">
                    <CrossplotArea 
                       layout={layout} 
                       setLayout={setLayout} 
                       hasSelection={hasSelection} 
                       setHasSelection={setHasSelection} 
                    />
                </div>
            </div>
            <SelectionInsight />
            <AgentBar />
        </div>
    );
};

export default AnalysisView;
