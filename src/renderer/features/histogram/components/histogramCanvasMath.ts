// Pure histogram axis/window math and SVG path helpers.
export const EPSILON = 1e-9;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function toLinearSpace(value: number, isLog: boolean) {
  return isLog ? Math.log10(value) : value;
}

export function fromLinearSpace(value: number, isLog: boolean) {
  return isLog ? 10 ** value : value;
}

export function roundWindowEdge(value: number) {
  return Number(value.toFixed(6));
}

export function interpolateAxisValue(min: number, max: number, ratio: number, isLog: boolean) {
  const start = toLinearSpace(min, isLog);
  const end = toLinearSpace(max, isLog);
  return fromLinearSpace(start + ((end - start) * ratio), isLog);
}

export function axisValueToRatio(value: number, min: number, max: number, isLog: boolean) {
  const start = toLinearSpace(min, isLog);
  const end = toLinearSpace(max, isLog);
  if (Math.abs(end - start) < EPSILON) return 0.5;
  return clamp((toLinearSpace(value, isLog) - start) / (end - start), 0, 1);
}

export function buildHistogramLinePath(
  points: Array<{ x: number; y: number }>,
) {
  if (points.length === 0) return '';
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

export function computeShiftedWindow(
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

export function computeZoomedWindow(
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

export function isWithinPlotArea(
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

