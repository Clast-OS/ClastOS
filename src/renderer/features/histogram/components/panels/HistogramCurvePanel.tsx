import { CURVE_DRAG_MIME, type CurveDragPayload } from '../../../../shared/types/drag';
import { selectedCrossplotIds } from '../../../crossplot/selectedCrossplotIds';
import { CurveSearchSelect } from '../../../crossplot/components/CurveSearchSelect';
import { PanelSection } from '../../../crossplot/components/panels/PanelSection';
import { useHistogramStore } from '../../histogramStore';

export function HistogramCurvePanel(props: { documentId: string }) {
  const document = useHistogramStore((state) => state.documents[props.documentId]);
  const updateConfig = useHistogramStore((state) => state.updateConfig);
  const config = document?.config;
  if (!config) return null;
  const ids = selectedCrossplotIds(config.datasets);
  const selectCurve = (match: { curve_id: string; curve_name: string }) => updateConfig(
    props.documentId,
    { curve: { curveId: match.curve_id, curveName: match.curve_name } },
    { refetch: true, silent: true },
  );
  return <PanelSection title="Value Curve">
    <div
      className="space-y-3"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const raw = event.dataTransfer.getData(CURVE_DRAG_MIME);
        if (!raw) return;
        const payload = JSON.parse(raw) as CurveDragPayload;
        selectCurve({ curve_id: payload.curveId, curve_name: payload.curveName });
      }}
    >
      <CurveSearchSelect
        datasetIds={ids.datasetIds}
        wellIds={ids.wellIds}
        valueLabel={config.curve?.curveName ?? ''}
        placeholder="Search curve or alias..."
        onSelect={selectCurve}
      />
      <div className="rounded-[10px] border border-slate-800 bg-slate-900/50 px-3 py-2 text-[10px] leading-5 text-slate-400">
        Histogram reuses crossplot curve resolution and selection logic, but collapses the view down to a single measured variable.
      </div>
    </div>
  </PanelSection>;
}
