import { useRef, useState } from 'react';
import { AlertTriangle, BarChart3, Layers3, Sparkles } from 'lucide-react';

import { getHistogramCanvasLayout } from '../histogramCanvasLayout';
import { resolveHistogramGroupColor } from '../histogramGroupColor';
import { useHistogramStore } from '../histogramStore';
import { commitUserNodeHistogramMarkers, syncUserNodeHistogramEndpointParams } from '../../user-nodes/userNodeHistogram';

function formatNumber(value: number | null) {
  return value == null ? '–' : value.toFixed(2);
}

function emptyState(message: string) {
  return <div className="flex flex-1 items-center justify-center p-8">
    <div className="max-w-md rounded-[16px] border border-slate-800 bg-[linear-gradient(180deg,rgba(17,24,39,0.92)_0%,rgba(10,15,24,0.96)_100%)] px-6 py-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-300">
        <BarChart3 className="h-5 w-5" />
      </div>
      <p className="text-sm text-slate-300">{message}</p>
    </div>
  </div>;
}

const EPSILON = 1e-9;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function toLinearSpace(value: number, isLog: boolean) {
  return isLog ? Math.log10(value) : value;
}

function fromLinearSpace(value: number, isLog: boolean) {
  return isLog ? 10 ** value : value;
}

function roundWindowEdge(value: number) {
  return Number(value.toFixed(6));
}

function interpolateAxisValue(min: number, max: number, ratio: number, isLog: boolean) {
  const start = toLinearSpace(min, isLog);
  const end = toLinearSpace(max, isLog);
  return fromLinearSpace(start + ((end - start) * ratio), isLog);
}

function axisValueToRatio(value: number, min: number, max: number, isLog: boolean) {
  const start = toLinearSpace(min, isLog);
  const end = toLinearSpace(max, isLog);
  if (Math.abs(end - start) < EPSILON) return 0.5;
  return clamp((toLinearSpace(value, isLog) - start) / (end - start), 0, 1);
}

function buildHistogramLinePath(
  points: Array<{ x: number; y: number }>,
) {
  if (points.length === 0) return '';
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

function computeShiftedWindow(
  startMin: number,
  startMax: number,
  domainMin: number,
  domainMax: number,
  ratio: number,
  isLog: boolean,
) {
  const minLinear = toLinearSpace(startMin, isLog);
  const maxLinear = toLinearSpace(startMax, isLog);
  const domainMinLinear = toLinearSpace(domainMin, isLog);
  const domainMaxLinear = toLinearSpace(domainMax, isLog);
  const span = maxLinear - minLinear;
  const maxStart = domainMaxLinear - span;
  const nextMinLinear = clamp(minLinear - (ratio * span), domainMinLinear, maxStart);
  const nextMaxLinear = nextMinLinear + span;
  return {
    min: roundWindowEdge(fromLinearSpace(nextMinLinear, isLog)),
    max: roundWindowEdge(fromLinearSpace(nextMaxLinear, isLog)),
  };
}

function computeZoomedWindow(
  viewMin: number,
  viewMax: number,
  domainMin: number,
  domainMax: number,
  focusRatio: number,
  zoomFactor: number,
  isLog: boolean,
) {
  const viewMinLinear = toLinearSpace(viewMin, isLog);
  const viewMaxLinear = toLinearSpace(viewMax, isLog);
  const domainMinLinear = toLinearSpace(domainMin, isLog);
  const domainMaxLinear = toLinearSpace(domainMax, isLog);
  const domainSpan = domainMaxLinear - domainMinLinear;
  const currentSpan = viewMaxLinear - viewMinLinear;
  const nextSpan = clamp(currentSpan * zoomFactor, Math.max(domainSpan * 0.02, EPSILON), domainSpan);
  const focusLinear = viewMinLinear + (currentSpan * focusRatio);
  const nextMinLinear = clamp(focusLinear - (nextSpan * focusRatio), domainMinLinear, domainMaxLinear - nextSpan);
  const nextMaxLinear = nextMinLinear + nextSpan;
  if (Math.abs(nextSpan - domainSpan) < EPSILON) return { min: null, max: null };
  return {
    min: roundWindowEdge(fromLinearSpace(nextMinLinear, isLog)),
    max: roundWindowEdge(fromLinearSpace(nextMaxLinear, isLog)),
  };
}

function isWithinPlotArea(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  chartWidth: number,
  chartHeight: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
  axisBand = 0,
) {
  const scaleX = rect.width / chartWidth;
  const scaleY = rect.height / chartHeight;
  const localX = clientX - rect.left;
  const localY = clientY - rect.top;
  return (
    localX >= left * scaleX
    && localX <= (chartWidth - right) * scaleX
    && localY >= top * scaleY
    && localY <= (chartHeight - bottom + axisBand) * scaleY
  );
}

export function HistogramCanvas(props: { documentId: string }) {
  const document = useHistogramStore((state) => state.documents[props.documentId]);
  const updateConfig = useHistogramStore((state) => state.updateConfig);
  const config = document?.config;
  const data = document?.data;
  const [isPanning, setIsPanning] = useState(false);
  const [endpointError, setEndpointError] = useState<string | null>(null);
  const panRef = useRef<{ clientX: number; max: number; min: number } | null>(null);
  const markerDragRef = useRef<{ id: string; pointerId: number } | null>(null);
  if (!config) return null;
  if (!config.curve) return emptyState('Choose a value curve to build the histogram.');
  if (config.datasets.length === 0) return emptyState('Select one or more wells or datasets to populate the histogram.');
  if (document?.loading && !data) return emptyState('Loading histogram data…');
  if (document?.error) return <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-rose-400">{document.error}</div>;
  if (!data || data.bins.length === 0 || data.stats.visible_points === 0) return emptyState('No valid samples matched the current curve, interval, and filters.');
  const groups = data.groups;
  const maxValue = Math.max(
    1,
    ...data.bins.map((binRow) => (
      config.groupMode === 'combined'
        ? binRow.total_value
        : Math.max(...groups.map((group) => binRow.groups[group.group_id]?.value ?? 0), 0)
    )),
  );
  const { bottom, frameBottomInset, frameInsetX, frameTop, height, left, right, top, width } = getHistogramCanvasLayout();
  const leftInsetPercent = `${(left / width) * 100}%`;
  const rightInsetPercent = `${(right / width) * 100}%`;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const binWidth = plotWidth / data.bins.length;
  const groupWidth = Math.max(binWidth / Math.max(groups.length, 1), 3);
  const domainMin = data.domain_x_range.min;
  const domainMax = data.domain_x_range.max;
  const viewMin = config.xMin ?? domainMin ?? data.x_range.min;
  const viewMax = config.xMax ?? domainMax ?? data.x_range.max;
  const endpointMarkers = config.userNodeEndpointMarkers ?? [];
  const groupColors = new Map(groups.map((group) => [group.group_id, resolveHistogramGroupColor(group, config.datasets)]));
  const canPan = (
    viewMin != null
    && viewMax != null
    && domainMin != null
    && domainMax != null
    && domainMax > domainMin
    && (toLinearSpace(viewMax, config.xLog) - toLinearSpace(viewMin, config.xLog))
      < (toLinearSpace(domainMax, config.xLog) - toLinearSpace(domainMin, config.xLog)) - EPSILON
  );
  const xTicks = Array.from({ length: 5 }).map((_, index) => {
    const ratio = index / 4;
    const min = viewMin ?? 0;
    const max = viewMax ?? 0;
    return { label: formatNumber(interpolateAxisValue(min, max, ratio, config.xLog)), ratio };
  });
  return <div className="relative flex-1 overflow-hidden">
    {data.ambiguous_matches.length > 0 && <div className="absolute top-4 z-10 flex items-center gap-2 rounded-[6px] border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300" style={{ left: leftInsetPercent }}>
      <AlertTriangle className="h-4 w-4" />
      <span>{data.ambiguous_matches.length} wells had ambiguous curve matches; the closest result was used when available.</span>
    </div>}
    <div className="absolute top-4 z-10 flex max-w-[40%] flex-wrap justify-end gap-2" style={{ right: rightInsetPercent }}>
      {groups.map((group) => <div key={group.group_id} className="rounded-[12px] border border-slate-800 bg-slate-950/68 px-3 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.18)]">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full shadow-[0_0_12px_rgba(255,255,255,0.12)]" style={{ backgroundColor: groupColors.get(group.group_id) ?? group.color_assigned }} />
          <span className="truncate text-xs font-medium text-slate-100">{group.label}</span>
        </div>
      </div>)}
    </div>
    <svg
      className={`h-full w-full select-none ${canPan ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'}`}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      onPointerDown={(event) => {
        if (!canPan || viewMin == null || viewMax == null || domainMin == null || domainMax == null) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (!isWithinPlotArea(event.clientX, event.clientY, rect, width, height, left, top, right, bottom, 36)) return;
        panRef.current = { clientX: event.clientX, min: viewMin, max: viewMax };
        event.currentTarget.setPointerCapture(event.pointerId);
        setIsPanning(true);
      }}
      onPointerMove={(event) => {
        if (markerDragRef.current) return;
        if (!panRef.current || viewMin == null || viewMax == null || domainMin == null || domainMax == null) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const ratio = (event.clientX - panRef.current.clientX) / Math.max(((width - left - right) / width) * rect.width, 1);
        const nextWindow = computeShiftedWindow(panRef.current.min, panRef.current.max, domainMin, domainMax, ratio, config.xLog);
        if (Math.abs(nextWindow.min - viewMin) < EPSILON && Math.abs(nextWindow.max - viewMax) < EPSILON) return;
        updateConfig(props.documentId, { xMin: nextWindow.min, xMax: nextWindow.max }, { refetch: true, silent: true });
      }}
      onPointerUp={(event) => {
        if (markerDragRef.current) return;
        panRef.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
        setIsPanning(false);
      }}
      onPointerCancel={() => {
        if (markerDragRef.current) return;
        panRef.current = null;
        setIsPanning(false);
      }}
      onWheel={(event) => {
        if (viewMin == null || viewMax == null || domainMin == null || domainMax == null || domainMax <= domainMin) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (!isWithinPlotArea(event.clientX, event.clientY, rect, width, height, left, top, right, bottom, 36)) return;
        event.preventDefault();
        const scaleX = rect.width / width;
        const localX = event.clientX - rect.left;
        const plotLeft = left * scaleX;
        const plotWidthPx = (width - left - right) * scaleX;
        const focusRatio = clamp((localX - plotLeft) / Math.max(plotWidthPx, 1), 0, 1);
        const nextWindow = computeZoomedWindow(viewMin, viewMax, domainMin, domainMax, focusRatio, event.deltaY < 0 ? 0.85 : 1.15, config.xLog);
        updateConfig(props.documentId, { xMin: nextWindow.min, xMax: nextWindow.max }, { refetch: true, silent: true });
      }}
    >
      <defs>
        <linearGradient id="histogram-panel-fill" x1="0%" x2="0%" y1="0%" y2="100%">
          <stop offset="0%" stopColor="#08111b" />
          <stop offset="100%" stopColor="#04070d" />
        </linearGradient>
      </defs>
      <rect x={frameInsetX} y={frameTop} width={width - (frameInsetX * 2)} height={height - frameTop - frameBottomInset} rx={18} fill="url(#histogram-panel-fill)" stroke="rgba(71,85,105,0.65)" />
      <line x1={left} y1={height - bottom} x2={width - right} y2={height - bottom} stroke="#64748B" strokeWidth={1} />
      <line x1={left} y1={top} x2={left} y2={height - bottom} stroke="#64748B" strokeWidth={1} />
      {Array.from({ length: 5 }).map((_, index) => {
        const ratio = index / 4;
        const y = top + plotHeight - (plotHeight * ratio);
        const value = maxValue * ratio;
        return <g key={index}>
          <line x1={left} y1={y} x2={width - right} y2={y} stroke="#1E293B" strokeWidth={1} strokeDasharray="5 7" />
          <text x={left - 10} y={y + 4} fill="#94A3B8" fontSize="10" textAnchor="end">
            {config.normalize === 'percent' ? `${value.toFixed(0)}%` : value.toFixed(0)}
          </text>
        </g>;
      })}
      {xTicks.map((tick) => {
        const x = left + (plotWidth * tick.ratio);
        return <g key={tick.ratio}>
          <line x1={x} y1={height - bottom} x2={x} y2={height - bottom + 6} stroke="#64748B" strokeWidth={1} />
          <text x={x} y={height - 46} fill="#94A3B8" fontSize="10" textAnchor="middle">{tick.label}</text>
        </g>;
      })}
      {config.renderMode === 'bars' && data.bins.map((binRow, binIndex) => groups.map((group, groupIndex) => {
        const groupValue = binRow.groups[group.group_id]?.value ?? 0;
        const barHeight = maxValue === 0 ? 0 : (groupValue / maxValue) * plotHeight;
        const offset = config.groupMode === 'combined' ? 0 : groupIndex * groupWidth;
        const widthValue = config.groupMode === 'combined' ? Math.max(binWidth - 2, 2) : Math.max(groupWidth - 1, 2);
        return <rect
          key={`${binRow.bin_start}-${group.group_id}`}
          x={left + (binIndex * binWidth) + offset + 1}
          y={top + plotHeight - barHeight}
          width={widthValue}
          height={barHeight}
          rx={2}
          fill={groupColors.get(group.group_id) ?? group.color_assigned}
          opacity={config.groupMode === 'combined' ? 0.88 : 0.78}
        />;
      }))}
      {config.renderMode === 'line' && groups.map((group) => {
        const path = buildHistogramLinePath(data.bins.map((binRow, binIndex) => {
          const groupValue = binRow.groups[group.group_id]?.value ?? 0;
          const barHeight = maxValue === 0 ? 0 : (groupValue / maxValue) * plotHeight;
          return {
            x: left + (binIndex * binWidth) + (binWidth / 2),
            y: top + plotHeight - barHeight,
          };
        }));
        if (!path) return null;
        return <path
          key={`line-${group.group_id}`}
          d={path}
          fill="none"
          stroke={groupColors.get(group.group_id) ?? group.color_assigned}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity={0.95}
        />;
      })}
      {viewMin != null && viewMax != null && endpointMarkers.map((marker) => {
        const ratio = axisValueToRatio(marker.value, viewMin, viewMax, config.xLog);
        const x = left + (plotWidth * ratio);
        return <g
          key={marker.id}
          className="cursor-ew-resize"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            markerDragRef.current = { id: marker.id, pointerId: event.pointerId };
            setEndpointError(null);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (markerDragRef.current?.id !== marker.id || markerDragRef.current.pointerId !== event.pointerId) return;
            const svg = event.currentTarget.ownerSVGElement;
            if (!svg) return;
            const rect = svg.getBoundingClientRect();
            const localX = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * width;
            const nextRatio = clamp((localX - left) / Math.max(plotWidth, 1), 0, 1);
            const nextValue = roundWindowEdge(interpolateAxisValue(viewMin, viewMax, nextRatio, config.xLog));
            const userNodeEndpointMarkers = endpointMarkers.map((item) => item.id === marker.id ? { ...item, value: nextValue } : item);
            updateConfig(props.documentId, {
              userNodeEndpointMarkers,
            }, { refetch: false, silent: true });
            syncUserNodeHistogramEndpointParams({ ...config, userNodeEndpointMarkers });
          }}
          onPointerUp={(event) => {
            event.stopPropagation();
            markerDragRef.current = null;
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
            const latest = useHistogramStore.getState().documents[props.documentId]?.config;
            if (!latest) return;
            void commitUserNodeHistogramMarkers(latest).catch((error: unknown) => {
              setEndpointError(error instanceof Error ? error.message : 'Could not update the user node endpoints.');
            });
          }}
          onPointerCancel={(event) => {
            markerDragRef.current = null;
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
          }}
        >
          <rect x={clamp(x - 18, left, width - right - 36)} y={top} width={36} height={plotHeight} fill="rgba(255,255,255,0.001)" pointerEvents="all" />
          <line x1={x} y1={top} x2={x} y2={height - bottom} stroke={marker.color} strokeWidth={3} strokeDasharray="7 5" opacity={0.95} />
          <circle cx={x} cy={top + 8} r={6} fill={marker.color} opacity={0.95} />
          <circle cx={x} cy={height - bottom - 8} r={6} fill={marker.color} opacity={0.95} />
          <rect x={clamp(x - 52, left, width - right - 104)} y={top + 12} width={104} height={42} rx={6} fill="rgba(15,23,42,0.9)" stroke={marker.color} strokeWidth={1} />
          <text x={clamp(x, left + 52, width - right - 52)} y={top + 29} fill={marker.color} fontSize="11" fontWeight="700" textAnchor="middle">{marker.label}</text>
          <text x={clamp(x, left + 52, width - right - 52)} y={top + 45} fill="#E2E8F0" fontSize="11" textAnchor="middle">{formatNumber(marker.value)}</text>
        </g>;
      })}
      <text x={left} y={56} fill="#64748B" fontSize="10" letterSpacing="1.6">FREQUENCY</text>
      <text x={width / 2} y={height - 14} fill="#E2E8F0" fontSize="12" textAnchor="middle">
        {config.curve.curveName}{config.xLog ? ' (log scale)' : ''}
      </text>
    </svg>
    {endpointError ? <div className="absolute left-1/2 top-4 z-20 max-w-md -translate-x-1/2 rounded-[6px] border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
      {endpointError}
    </div> : null}
    <div className="pointer-events-none absolute bottom-6 rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-[10px] text-slate-400 shadow-[0_10px_30px_rgba(0,0,0,0.18)]" style={{ right: rightInsetPercent }}>
      <span className="inline-flex items-center gap-1"><Layers3 className="h-3 w-3" /> {config.binCount} bins</span>
      <span className="mx-2 text-slate-600">•</span>
      <span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3" /> {config.normalize === 'percent' ? 'Percent normalized' : 'Counts'}</span>
      {(canPan || (domainMin != null && domainMax != null && domainMax > domainMin)) && <>
        <span className="mx-2 text-slate-600">•</span>
        <span>{canPan ? 'Drag to pan' : 'Wheel to zoom'}</span>
      </>}
    </div>
  </div>;
}
