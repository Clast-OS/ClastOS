/* 
 * Agent Analysis:
 * - New component to house Datasets and Axes panels on the left side.
 */

import { DatasetPanel } from './panels/DatasetPanel';
import { AxesPanel } from './panels/AxesPanel';
import { ReferenceLinesPanel } from './panels/ReferenceLinesPanel';
import { PickettLinesPanel } from './panels/PickettLinesPanel';

export default function LeftPanel() {
  return (
    <div className="w-[280px] lg:w-[320px] bg-[#13161E] border-r border-slate-800 flex flex-col overflow-y-auto shrink-0 z-10">
      <DatasetPanel />
      <AxesPanel />
      <ReferenceLinesPanel />
      <PickettLinesPanel />
    </div>
  );
}
