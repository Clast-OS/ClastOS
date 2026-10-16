/**
 * Tie-point depth warping — TypeScript preview twin of
 * `backend/petrophysics/depth_align/warp.py`.
 *
 * The renderer needs the warp live (every tie-point drag) while the backend
 * owns the saved, full-resolution result. Both implementations must stay
 * semantically identical; the numeric vectors in `warp.test.ts` are mirrored
 * 1:1 in `backend/tests/test_depth_align_warp.py`.
 *
 * Semantics: tie points map a reference depth to the matching target depth.
 * Between tie points the mapping is piecewise linear; outside the tie-point
 * range the nearest shift is held constant. Target values are resampled onto
 * the reference grid with bracketed linear interpolation; a null sample falls
 * back to its non-null neighbour, and depths outside the target range stay
 * null.
 */
export interface TiePoint {
  refDepth: number
  tgtDepth: number
}

/** Sort tie points by reference depth and validate monotonicity. */
export function prepareTiePoints(points: TiePoint[]): TiePoint[] {
  if (points.length === 0) throw new Error('At least one tie point is required.')
  const sorted = [...points].sort((a, b) => a.refDepth - b.refDepth)
  for (const point of sorted) {
    if (!Number.isFinite(point.refDepth) || !Number.isFinite(point.tgtDepth)) {
      throw new Error('Tie point depths must be finite numbers.')
    }
  }
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].refDepth <= sorted[i - 1].refDepth) {
      throw new Error('Tie points must have strictly increasing reference depths.')
    }
    if (sorted[i].tgtDepth <= sorted[i - 1].tgtDepth) {
      throw new Error('Tie points must have strictly increasing target depths.')
    }
  }
  return sorted
}

/** Map a reference depth to the corresponding target depth. */
export function mapRefToTargetDepth(refDepth: number, prepared: TiePoint[]): number {
  const first = prepared[0]
  const last = prepared[prepared.length - 1]
  if (refDepth <= first.refDepth) return refDepth + (first.tgtDepth - first.refDepth)
  if (refDepth >= last.refDepth) return refDepth + (last.tgtDepth - last.refDepth)
  for (let i = 0; i < prepared.length - 1; i += 1) {
    const p1 = prepared[i]
    const p2 = prepared[i + 1]
    if (refDepth >= p1.refDepth && refDepth <= p2.refDepth) {
      const t = (refDepth - p1.refDepth) / (p2.refDepth - p1.refDepth)
      return p1.tgtDepth + t * (p2.tgtDepth - p1.tgtDepth)
    }
  }
  return refDepth
}

/**
 * Inverse mapping (target depth → reference depth). Preview-only helper for
 * the tie-point ghost when the user starts a pair on the target track; the
 * saved warp never needs it.
 */
export function mapTargetToRefDepth(tgtDepth: number, prepared: TiePoint[]): number {
  const first = prepared[0]
  const last = prepared[prepared.length - 1]
  if (tgtDepth <= first.tgtDepth) return tgtDepth + (first.refDepth - first.tgtDepth)
  if (tgtDepth >= last.tgtDepth) return tgtDepth + (last.refDepth - last.tgtDepth)
  for (let i = 0; i < prepared.length - 1; i += 1) {
    const p1 = prepared[i]
    const p2 = prepared[i + 1]
    if (tgtDepth >= p1.tgtDepth && tgtDepth <= p2.tgtDepth) {
      const t = (tgtDepth - p1.tgtDepth) / (p2.tgtDepth - p1.tgtDepth)
      return p1.refDepth + t * (p2.refDepth - p1.refDepth)
    }
  }
  return tgtDepth
}

function isNullValue(value: number | null | undefined): boolean {
  return value === null || value === undefined || !Number.isFinite(value)
}

/** Bracketed linear interpolation on the real depth axis; null for gaps. */
function sampleTargetValue(depth: number, depths: number[], values: Array<number | null>): number | null {
  let lo = 0
  let hi = depths.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (depths[mid] <= depth) lo = mid + 1
    else hi = mid
  }
  const j = Math.min(Math.max(lo, 1), depths.length - 1)
  const d0 = depths[j - 1]
  const d1 = depths[j]
  const v0 = values[j - 1]
  const v1 = values[j]
  const span = d1 - d0
  const frac = span > 0 ? (depth - d0) / span : 0
  const v0Null = isNullValue(v0)
  const v1Null = isNullValue(v1)
  if (v0Null && v1Null) return null
  if (v0Null) return v1 as number
  if (v1Null) return v0 as number
  return (v0 as number) + frac * ((v1 as number) - (v0 as number))
}

/** Resample target values onto the reference depth grid through the tie points. */
export function warpTargetToReference(
  refDepths: number[],
  tgtDepths: number[],
  tgtValues: Array<number | null>,
  points: TiePoint[],
): Array<number | null> {
  const prepared = prepareTiePoints(points)
  const out: Array<number | null> = new Array(refDepths.length).fill(null)
  if (tgtDepths.length < 2) return out
  const firstDepth = tgtDepths[0]
  const lastDepth = tgtDepths[tgtDepths.length - 1]
  for (let i = 0; i < refDepths.length; i += 1) {
    const targetDepth = mapRefToTargetDepth(refDepths[i], prepared)
    if (targetDepth < firstDepth || targetDepth > lastDepth) continue
    out[i] = sampleTargetValue(targetDepth, tgtDepths, tgtValues)
  }
  return out
}
