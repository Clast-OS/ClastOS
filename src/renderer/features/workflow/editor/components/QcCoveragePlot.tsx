export interface QcPlotCurve {
  well_id: string;
  well_name: string;
  curve_name: string;
  measurement: string;
  flags: string[];
  sample_count: number;
  valid_count: number;
  missing_count: number;
  outlier_depths: number[];
  valid_intervals: Array<[number, number]>;
  outlier_count: number;
}

const CHART_HEIGHT = 430;
const PLOT_TOP = 24;
const PLOT_BOTTOM = 16;
const AXIS_WIDTH = 46;
const TRACK_WIDTH = 22;
const TRACK_GAP = 2;
const VALID_COLOR = '#22C55E';
const OUTLIER_COLOR = '#FFFFFF';

function formatDepth(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k` : `${Math.round(value)}`;
}

const numberArray = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item)) : [];

const intervalArray = (value: unknown): Array<[number, number]> =>
  Array.isArray(value)
    ? value.flatMap((item) => {
      if (!Array.isArray(item) || item.length < 2) return [];
      const [top, base] = item;
      return typeof top === 'number' && typeof base === 'number' && Number.isFinite(top) && Number.isFinite(base)
        ? [[top, base] as [number, number]]
        : [];
    })
    : [];

/** Pull plottable curves out of a QC node `outputs` blob. Pure. */
export function qcPlotCurves(outputs: unknown): QcPlotCurve[] {
  if (!outputs || typeof outputs !== 'object') return [];
  const summary = (outputs as Record<string, unknown>).summary;
  if (!summary || typeof summary !== 'object') return [];
  const curves = (summary as Record<string, unknown>).curves;
  if (!Array.isArray(curves)) return [];
  return curves.flatMap((curve) => {
    if (!curve || typeof curve !== 'object') return [];
    const record = curve as Record<string, unknown>;
    if (typeof record.curve_name !== 'string' || typeof record.well_id !== 'string') return [];
    const stats = (record.stats ?? {}) as Record<string, unknown>;
    return [{
      well_id: record.well_id,
      well_name: typeof record.well_name === 'string' ? record.well_name : record.well_id,
      curve_name: record.curve_name,
      measurement: typeof record.measurement === 'string' ? record.measurement : '',
      flags: Array.isArray(record.flags) ? record.flags.filter((flag): flag is string => typeof flag === 'string') : [],
      sample_count: typeof record.sample_count === 'number' ? record.sample_count : 0,
      valid_count: typeof record.valid_count === 'number' ? record.valid_count : 0,
      missing_count: typeof record.missing_count === 'number' ? record.missing_count : 0,
      outlier_depths: numberArray(record.outlier_depths),
      valid_intervals: intervalArray(record.valid_intervals),
      outlier_count: typeof stats.outlier_count === 'number' ? stats.outlier_count : 0,
    }];
  });
}

/**
 * Visual QC report in the coverage-plot language: one panel per well, one
 * track per audited curve. Valid samples render as bars (gaps stay empty —
 * missing data needs no extra mark); outliers render as black flags at depth.
 */
export function QcCoveragePlot({ curves }: { curves: QcPlotCurve[] }) {
  if (curves.length === 0) {
    return <p className="text-[11px] text-slate-500">Run the QC Audit node to see coverage.</p>;
  }
  const byWell = new Map<string, { name: string; curves: QcPlotCurve[] }>();
  for (const curve of curves) {
    const entry = byWell.get(curve.well_id) ?? { name: curve.well_name || curve.well_id, curves: [] };
    entry.curves.push(curve);
    byWell.set(curve.well_id, entry);
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-widest text-slate-500">Audit coverage</p>
        <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-white" /> Outlier
        </span>
      </div>
      {Array.from(byWell, ([wellId, well]) => (
        <QcWellPanel key={wellId} name={well.name} curves={well.curves} />
      ))}
    </div>
  );
}

function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  const sorted = intervals
    .map(([start, end]) => [Math.min(start, end), Math.max(start, end)] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  return sorted.reduce<Array<[number, number]>>((merged, interval) => {
    const previous = merged[merged.length - 1];
    if (previous && interval[0] <= previous[1]) previous[1] = Math.max(previous[1], interval[1]);
    else merged.push([...interval]);
    return merged;
  }, []);
}

function QcWellPanel({ name, curves }: { name: string; curves: QcPlotCurve[] }) {
  const depths = curves.flatMap((curve) => [
    ...curve.valid_intervals.flatMap(([top, base]) => [top, base]),
    ...curve.outlier_depths,
  ]);
  const axisMin = depths.length > 0 ? Math.min(...depths) : 0;
  const rawMax = depths.length > 0 ? Math.max(...depths) : 1;
  const axisMax = rawMax > axisMin ? rawMax : axisMin + 1;
  const plotHeight = CHART_HEIGHT - PLOT_TOP - PLOT_BOTTOM;
  const y = (depth: number) => PLOT_TOP + ((depth - axisMin) / (axisMax - axisMin)) * plotHeight;
  const width = AXIS_WIDTH + Math.max(curves.length * (TRACK_WIDTH + TRACK_GAP), 1);
  const tickDepths = [0, 0.25, 0.5, 0.75, 1].map((fraction) => axisMin + (axisMax - axisMin) * fraction);
  const flagged = curves.reduce((sum, curve) => sum + curve.outlier_depths.length, 0);
  const totalValid = curves.reduce((sum, curve) => sum + curve.valid_count, 0);
  const totalSamples = curves.reduce((sum, curve) => sum + curve.sample_count, 0);
  const validPercent = totalSamples > 0 ? Math.round((totalValid / totalSamples) * 100) : 0;
  const logUnion = mergeIntervals(curves.flatMap((curve) => curve.valid_intervals));

  return (
    <section className="min-w-max rounded-[6px] bg-[#1c262b] p-2 shadow-lg">
      <div className="mb-2 flex items-center justify-between px-1">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            {name}
            {flagged > 0 && (
              <span title={`${flagged} outlier${flagged !== 1 ? 's' : ''} flagged in this well`} className="rounded-[6px] bg-amber-500/15 px-1 py-px font-mono text-[10px] text-amber-300">
                OUT
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] text-text-secondary">
            {curves.length} measurement track{curves.length !== 1 ? 's' : ''} · depth {Math.round(axisMin)}–{Math.round(axisMax)}
            {flagged > 0 ? ` · ${flagged} outlier${flagged !== 1 ? 's' : ''}` : ''}
          </div>
        </div>
        <div className="text-[10px] font-jetbrains text-text-secondary">{validPercent}% valid</div>
      </div>
      <svg width={width + 12} height={CHART_HEIGHT} role="img" aria-label={`QC audit coverage for ${name}`}>
        {tickDepths.map((depth) => (
          <g key={depth}>
            <line x1={AXIS_WIDTH} y1={y(depth)} x2={width} y2={y(depth)} stroke="#37474f" strokeWidth="0.5" />
            <text x={AXIS_WIDTH - 5} y={y(depth) + 3} textAnchor="end" fontSize="8" fill="#78909c" fontFamily="JetBrains Mono, monospace">{formatDepth(depth)}</text>
          </g>
        ))}
        {logUnion.map(([start, end]) => <line key={`${start}-${end}`} x1={10} y1={y(start)} x2={10} y2={y(end)} stroke="#fff" strokeWidth="2.2" strokeDasharray="2,3"><title>{`${name} · log coverage ${Math.round(start)}–${Math.round(end)}`}</title></line>)}
        <line x1={AXIS_WIDTH} y1={y(axisMax)} x2={width} y2={y(axisMax)} stroke="#ff7043" strokeDasharray="4,3" />
        <text x={width + 2} y={y(axisMax) + 3} fontSize="8" fill="#ff7043" fontFamily="JetBrains Mono, monospace">TD {Math.round(axisMax)}</text>
        {curves.map((curve, index) => {
          const x = AXIS_WIDTH + index * (TRACK_WIDTH + TRACK_GAP);
          const pct = curve.sample_count > 0 ? (curve.valid_count / curve.sample_count) * 100 : 0;
          return (
            <g key={`${curve.curve_name}-${index}`} transform={`translate(${x},0)`}>
              <text x={TRACK_WIDTH / 2} y={PLOT_TOP - 8} textAnchor="middle" fontSize="7.5" fill="#b0bec5" fontFamily="Inter, sans-serif">
                {curve.curve_name.slice(0, 4)}<title>{`${curve.curve_name}${curve.measurement ? ` [${curve.measurement}]` : ''} · ${curve.valid_count}/${curve.sample_count} valid`}</title>
              </text>
              {curve.valid_intervals.map(([top, base], intervalIndex) => {
                const clampedTop = Math.max(Math.min(top, base), axisMin);
                const clampedBase = Math.min(Math.max(top, base), axisMax);
                if (clampedBase <= clampedTop) return null;
                return (
                  <rect
                    key={intervalIndex}
                    x={3}
                    y={y(clampedTop)}
                    width={TRACK_WIDTH - 6}
                    height={Math.max(y(clampedBase) - y(clampedTop), 3)}
                    rx="2"
                    fill={VALID_COLOR}
                    fillOpacity={Math.max(0.25, pct / 100)}
                  ><title>{`${name} · ${curve.curve_name} | ${Math.round(clampedTop)}–${Math.round(clampedBase)} · ${Math.round(pct)}% valid`}</title></rect>
                );
              })}
              {curve.outlier_depths.map((depth, depthIndex) => (
                <rect
                  key={depthIndex}
                  data-testid="qc-outlier-flag"
                  x={3}
                  y={y(depth) - 3}
                  width={TRACK_WIDTH - 6}
                  height={6}
                  rx="1"
                  fill={OUTLIER_COLOR}
                >
                  <title>{`${name} · ${curve.curve_name} outlier at ${Math.round(depth)} (${curve.outlier_count} total)`}</title>
                </rect>
              ))}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-text-secondary">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-white" />Dashed white = log coverage union</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: VALID_COLOR }} />Valid samples</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[2px] bg-white" />Outlier</span>
      </div>
    </section>
  );
}
