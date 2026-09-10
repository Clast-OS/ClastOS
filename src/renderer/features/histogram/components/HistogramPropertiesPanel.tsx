import { HistogramFiltersPanel } from './panels/HistogramFiltersPanel';
import { HistogramDisplayPanel } from './panels/HistogramDisplayPanel';

export default function HistogramPropertiesPanel(props: { documentId: string }) {
  return <div className="flex h-full flex-col overflow-y-auto bg-[linear-gradient(180deg,#171d29_0%,#121723_100%)]">
    <HistogramFiltersPanel documentId={props.documentId} />
    <HistogramDisplayPanel documentId={props.documentId} />
  </div>;
}
