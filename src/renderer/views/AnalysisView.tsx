// src/renderer/views/AnalysisView.tsx
import React from 'react';
import CrossplotArea from '../features/crossplot/components/CrossplotArea';
import { usePlotInstance } from '../hooks/usePlotInstance';
import type { PlotComponentProps } from '../plots/types';

const AnalysisView: React.FC<PlotComponentProps> = (props) => {
  usePlotInstance(props, 'crossplot');

  return (
    <div className="flex flex-1 h-full w-full overflow-hidden">
      <CrossplotArea layout="standalone" />
    </div>
  );
};

export default AnalysisView;
