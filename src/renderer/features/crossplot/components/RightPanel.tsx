/* 
 * Agent Analysis:
 * - Integration: Serves as pure presenter mapping the 6 sub-panels.
 */

import { DatasetPanel } from './panels/DatasetPanel';
import { AxesPanel } from './panels/AxesPanel';
import { FiltersPanel } from './panels/FiltersPanel';
import { TrendlinesPanel } from './panels/TrendlinesPanel';
import { ReferenceLinesPanel } from './panels/ReferenceLinesPanel';
import { DisplayPanel } from './panels/DisplayPanel';

export default function RightPanel() {
  return (
    <div className="w-[280px] lg:w-[320px] bg-[#13161E] border-l border-slate-800 flex flex-col overflow-y-auto shrink-0 z-10">
      <DatasetPanel />
      <AxesPanel />
      <FiltersPanel />
      <TrendlinesPanel />
      <ReferenceLinesPanel />
      <DisplayPanel />
    </div>
  );
}
