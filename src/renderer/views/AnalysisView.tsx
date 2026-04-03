// src/renderer/views/AnalysisView.tsx
import React from 'react';
import CrossplotArea from '../features/crossplot/components/CrossplotArea';

const AnalysisView: React.FC = () => (
  <div className="flex flex-1 h-full w-full overflow-hidden">
    <CrossplotArea layout="standalone" />
  </div>
);

export default AnalysisView;
