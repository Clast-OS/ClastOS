/**
 * Pure fill-polygon math for Canvas_1.0, ported from the classic engine
 * (`buildRefSegments` / `buildPolySegments`) so shading visuals match
 * exactly: pos/neg polygons split at every crossing with interpolated
 * intersection points. No Pixi here — unit-testable.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Segment {
  /** Polygon edge on the curve side, in draw order. */
  pts: Point[];
  /** Second polygon edge (between-fills); drawn reversed to close the polygon. */
  bSide?: Point[];
  /** True when the polygon sits on the positive side of the boundary. */
  positive: boolean;
}

const CROSS_EPSILON = 0.001;

/**
 * Split curve points against a vertical boundary x into positive/negative
 * polygons (used by left/right/reference fills).
 */
export function buildRefSegments(points: Point[], boundaryX: number): Segment[] {
  const segments: Segment[] = [];
  let current: Segment | null = null;
  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    if (!pt) continue;
    const diff = pt.x - boundaryX;
    const isPositive = diff >= 0;
    if (current === null) {
      current = { pts: [{ ...pt }], positive: isPositive };
      continue;
    }
    const prevPt = points[i - 1] ?? pt;
    const prevDiff = prevPt.x - boundaryX;
    const crossed = prevDiff >= 0 !== isPositive;
    if (crossed && Math.abs(prevDiff - diff) > CROSS_EPSILON) {
      const t = prevDiff / (prevDiff - diff);
      const crossY = prevPt.y + t * (pt.y - prevPt.y);
      current.pts.push({ x: boundaryX, y: crossY });
      segments.push(current);
      current = { pts: [{ x: boundaryX, y: crossY }, { ...pt }], positive: isPositive };
    } else {
      current.pts.push({ ...pt });
    }
  }
  if (current && current.pts.length >= 2) segments.push(current);
  return segments;
}

/**
 * Split paired curve samples (primary x vs target x) into positive/negative
 * polygons where positive means primary is right of target (used by
 * between-curve fills). Each segment carries the primary edge (pts) and the
 * target edge (bSide); draw pts forward then bSide reversed to close.
 */
export function buildPolySegments(
  samples: Array<{ xP: number; xT: number; y: number }>,
): Segment[] {
  const segments: Segment[] = [];
  let aSide: Point[] = [];
  let bSide: Point[] = [];
  let positive: boolean | null = null;
  const flush = () => {
    if (positive !== null && aSide.length >= 2 && bSide.length >= 2) {
      segments.push({ pts: aSide, bSide, positive });
    }
    aSide = [];
    bSide = [];
    positive = null;
  };
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    if (!s) continue;
    const diff = s.xP - s.xT;
    const nowPositive = diff >= 0;
    if (positive !== null && nowPositive !== positive) {
      const prev = samples[i - 1];
      if (prev) {
        const prevDiff = prev.xP - prev.xT;
        if (Math.abs(prevDiff - diff) > CROSS_EPSILON) {
          const t = prevDiff / (prevDiff - diff);
          const crossY = prev.y + t * (s.y - prev.y);
          const crossX = prev.xP + t * (s.xP - prev.xP);
          aSide.push({ x: crossX, y: crossY });
          bSide.push({ x: crossX, y: crossY });
          flush();
          // The crossing point opens the next polygon on both edges.
          aSide.push({ x: crossX, y: crossY });
          bSide.push({ x: crossX, y: crossY });
        }
      }
    }
    positive = nowPositive;
    aSide.push({ x: s.xP, y: s.y });
    bSide.push({ x: s.xT, y: s.y });
  }
  flush();
  return segments;
}

/** Interpolate the target-curve value at an arbitrary depth (null-safe). */
export function interpolateValueAtDepth(
  depths: number[],
  values: Array<number | null | undefined>,
  targetDepth: number,
): number | null {
  if (depths.length === 0) return null;
  const ascending = (depths[0] ?? 0) <= (depths[depths.length - 1] ?? 0);
  const minDepth = ascending ? depths[0] : depths[depths.length - 1];
  const maxDepth = ascending ? depths[depths.length - 1] : depths[0];
  if (minDepth === undefined || maxDepth === undefined) return null;
  if (targetDepth < minDepth || targetDepth > maxDepth) return null;

  let low = 0;
  let high = depths.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const midDepth = depths[mid];
    if (midDepth === targetDepth) {
      const exact = values[mid];
      return exact === null || exact === undefined ? null : exact;
    }
    const goRight = ascending ? (midDepth ?? 0) < targetDepth : (midDepth ?? 0) > targetDepth;
    if (goRight) low = mid + 1;
    else high = mid - 1;
  }

  const lowerIndex = Math.max(0, Math.min(high, depths.length - 1));
  const upperIndex = Math.max(0, Math.min(low, depths.length - 1));
  if (lowerIndex === upperIndex) {
    const exact = values[lowerIndex];
    return exact === null || exact === undefined ? null : exact;
  }
  const lowerValue = values[lowerIndex];
  const upperValue = values[upperIndex];
  if (lowerValue === null || lowerValue === undefined || upperValue === null || upperValue === undefined) return null;
  const lowerDepth = depths[lowerIndex];
  const upperDepth = depths[upperIndex];
  if (lowerDepth === undefined || upperDepth === undefined) return null;
  const span = upperDepth - lowerDepth;
  if (span === 0) return lowerValue;
  const t = (targetDepth - lowerDepth) / span;
  return lowerValue + t * (upperValue - lowerValue);
}

/** Binary-search the nearest depth sample index (used for live header values). */
export function findNearestDepth(depthArray: number[], targetDepth: number): number {
  if (depthArray.length === 0) return -1;
  let low = 0;
  let high = depthArray.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const midDepth = depthArray[mid];
    if (midDepth === targetDepth) return mid;
    if ((midDepth ?? 0) < targetDepth) low = mid + 1;
    else high = mid - 1;
  }
  if (low >= depthArray.length) return depthArray.length - 1;
  if (high < 0) return 0;
  const lo = depthArray[low];
  const hi = depthArray[high];
  if (lo === undefined || hi === undefined) return 0;
  return Math.abs(lo - targetDepth) < Math.abs(hi - targetDepth) ? low : high;
}

/** Point-to-segment distance for curve hit-testing (legacy behavior). */
export function distanceToSegment(
  point: Point,
  start: Point,
  end: Point,
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (dx === 0 && dy === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

/** True for null/NaN and the classic render-break sentinels. */
export function isInvalidSample(value: number | null | undefined): boolean {
  return value === null || value === undefined || Number.isNaN(value) || value === -9999 || value === -999.25;
}
