import { HistogramCanvas } from './HistogramCanvas';
import { HistogramBottomBar } from './HistogramBottomBar';
import { HistogramDatasetPanel } from './panels/HistogramDatasetPanel';
import { HistogramCurvePanel } from './panels/HistogramCurvePanel';
import { HistogramIntervalPanel } from './panels/HistogramIntervalPanel';

export function HistogramArea(props: { documentId: string }) {
  return <div className="flex h-full w-full bg-[#0a0f18]">
    <div className="flex w-[280px] shrink-0 flex-col overflow-y-auto border-r border-slate-800 bg-[linear-gradient(180deg,#171d29_0%,#121723_100%)] shadow-[inset_-1px_0_0_rgba(148,163,184,0.08)] lg:w-[320px]">
      <HistogramDatasetPanel documentId={props.documentId} />
      <HistogramCurvePanel documentId={props.documentId} />
      <HistogramIntervalPanel documentId={props.documentId} />
    </div>
    <div className="flex min-w-0 flex-1 flex-col bg-[radial-gradient(circle_at_top,#152238_0%,#0b0f17_48%,#090c12_100%)]">
      <HistogramCanvas documentId={props.documentId} />
      <HistogramBottomBar documentId={props.documentId} />
    </div>
  </div>;
}
