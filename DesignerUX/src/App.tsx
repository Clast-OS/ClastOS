/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import WellCanvas from './components/WellCanvas';
import CrossplotArea from './components/CrossplotArea';
import AgentBar from './components/AgentBar';

export default function App() {
  const [layout, setLayout] = useState<'standalone' | 'split' | 'overlay' | 'floating'>('split');
  const [hasSelection, setHasSelection] = useState(true);
  const [activeTheme, setActiveTheme] = useState('Dark');

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0F1117] text-slate-300 font-sans overflow-hidden">
      <div className="flex-1 flex flex-row overflow-hidden relative">
        {layout !== 'standalone' && <WellCanvas layout={layout} hasSelection={hasSelection} activeTheme={activeTheme} />}
        <CrossplotArea layout={layout} setLayout={setLayout} hasSelection={hasSelection} setHasSelection={setHasSelection} activeTheme={activeTheme} setActiveTheme={setActiveTheme} />
      </div>
      <AgentBar />
    </div>
  );
}
