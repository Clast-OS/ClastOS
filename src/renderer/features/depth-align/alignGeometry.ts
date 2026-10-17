/**
 * Pure geometry for the Depth Alignment canvas: depth viewport math, track
 * value mapping, path building, and anchor edit rules. No React, no DOM —
 * every function here is unit tested.
 */
import type { DepthAlignAnchor } from './types'

export interface DepthViewport {
  top: number
  base: number
}

export const MIN_VIEWPORT_SPAN = 0.5
const MAX_VIEWPORT_SPAN = 1e7
/** Smallest depth gap kept between neighbouring tie points while dragging. */
export const MIN_ANCHOR_GAP = 1e-3

export function fitViewport(from: number, to: number, padFraction = 0.02): DepthViewport {
  const span = Math.max(to - from, MIN_VIEWPORT_SPAN)
  const pad = span * padFraction
  return { top: from - pad, base: to + pad }
}

export function zoomViewport(viewport: DepthViewport, anchorDepth: number, factor: number): DepthViewport {
  const span = viewport.base - viewport.top
  const nextSpan = Math.min(Math.max(span * factor, MIN_VIEWPORT_SPAN), MAX_VIEWPORT_SPAN)
  const ratio = span > 0 ? (anchorDepth - viewport.top) / span : 0.5
  const top = anchorDepth - ratio * nextSpan
  return { top, base: top + nextSpan }
}

export function panViewport(viewport: DepthViewport, deltaDepth: number): DepthViewport {
  return { top: viewport.top + deltaDepth, base: viewport.base + deltaDepth }
}

export function depthToY(depth: number, viewport: DepthViewport, y0: number, height: number): number {
  const span = Math.max(viewport.base - viewport.top, Number.EPSILON)
  return y0 + ((depth - viewport.top) / span) * height
}

export function yToDepth(y: number, viewport: DepthViewport, y0: number, height: number): number {
  const span = Math.max(viewport.base - viewport.top, Number.EPSILON)
  return viewport.top + ((y - y0) / Math.max(height, 1)) * span
}

export function valueToX(value: number, min: number, max: number, x0: number, width: number): number {
  const span = max - min
  if (span <= 0) return x0 + width / 2
  return x0 + ((value - min) / span) * width
}

/** SVG path for one curve; nulls lift the pen. */
export function curvePath(
  depths: number[],
  values: Array<number | null>,
  viewport: DepthViewport,
  y0: number,
  height: number,
  xFor: (value: number) => number,
): string {
  let d = ''
  let penDown = false
  for (let i = 0; i < depths.length; i += 1) {
    const value = values[i]
    if (value === null || !Number.isFinite(value)) {
      penDown = false
      continue
    }
    const x = xFor(value)
    const y = depthToY(depths[i], viewport, y0, height)
    d += `${penDown ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`
    penDown = true
  }
  return d
}

/** Value range with headroom so curves do not touch the track edges. */
export function niceRange(values: Array<number | null>, padding = 0.05): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const value of values) {
    if (value === null || !Number.isFinite(value)) continue
    if (value < min) min = value
    if (value > max) max = value
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 }
  if (max - min < 1e-9) {
    const pad = Math.max(Math.abs(max) * 0.01, 0.5)
    return { min: min - pad, max: max + pad }
  }
  const pad = (max - min) * padding
  return { min: min - pad, max: max + pad }
}

/** Clamp a tie-point drag so neighbour ordering (and geology) is preserved. */
export function clampAnchorDepth(
  anchors: Array<Pick<DepthAlignAnchor, 'refDepth' | 'tgtDepth'>>,
  index: number,
  side: 'ref' | 'tgt',
  depth: number,
): number {
  const key = side === 'ref' ? 'refDepth' : 'tgtDepth'
  const prev = anchors[index - 1]
  const next = anchors[index + 1]
  const lower = prev ? prev[key] + MIN_ANCHOR_GAP : Number.NEGATIVE_INFINITY
  const upper = next ? next[key] - MIN_ANCHOR_GAP : Number.POSITIVE_INFINITY
  if (lower > upper && prev && next) return (prev[key] + next[key]) / 2
  return Math.min(Math.max(depth, lower), upper)
}

export function insertAnchorSorted(anchors: DepthAlignAnchor[], anchor: DepthAlignAnchor): DepthAlignAnchor[] {
  const next = [...anchors, anchor]
  next.sort((a, b) => a.refDepth - b.refDepth)
  return next
}


/**
 * Pick a (target - reference) depth offset for a *new* tie point from an existing
 * set. Uses the anchor whose anchor-coordinate is the nearest one at or above
 * (whichever exists) below the cursor; when there is no upper neighbour the
 * (shallowest) existing anchor is reused, when there are none at all the offset is 0.
 * `anchorCoordinate` picks whether matching runs against `refDepth` or `tgtDepth`.
 */
export function deriveAnchorTrendDelta(
  anchors: Array<Pick<DepthAlignAnchor, 'refDepth' | 'tgtDepth'>>,
  newDepth: number,
  anchorCoordinate: 'refDepth' | 'tgtDepth' = 'refDepth',
): number {
  if (anchors.length === 0) return 0
  const items = anchors
    .map((anchor) => ({ anchor, coordinate: anchor[anchorCoordinate], delta: anchor.tgtDepth - anchor.refDepth }))
    .sort((a, b) => a.coordinate - b.coordinate)
  let chosen = items[0]
  for (const item of items) {
    if (item.coordinate <= newDepth) chosen = item
    else break
  }
  return chosen.delta
}

export function sumAbsShift(anchors: DepthAlignAnchor[]): { meanAbsShift: number; maxAbsShift: number } {
  if (anchors.length === 0) return { meanAbsShift: 0, maxAbsShift: 0 }
  const shifts = anchors.map((anchor) => Math.abs(anchor.tgtDepth - anchor.refDepth))
  const sum = shifts.reduce((total, shift) => total + shift, 0)
  return { meanAbsShift: sum / shifts.length, maxAbsShift: Math.max(...shifts) }
}

let anchorCounter = 0

export function createAnchorId(): string {
  anchorCounter += 1
  return `anchor-${Date.now().toString(36)}-${anchorCounter}`
}

/**
 * Re-id duplicate anchor ids (e.g. persisted review suggestions minted with
 * colliding `auto-<n>` ids) so React keys, selection, and drag state keep a
 * one-to-one relationship with the rendered handles. Returns the input array
 * when every id is already unique.
 */
export function ensureUniqueAnchorIds(anchors: DepthAlignAnchor[]): DepthAlignAnchor[] {
  const seen = new Set<string>()
  let changed = false
  const next = anchors.map((anchor) => {
    if (anchor.id && !seen.has(anchor.id)) {
      seen.add(anchor.id)
      return anchor
    }
    changed = true
    const id = createAnchorId()
    seen.add(id)
    return { ...anchor, id }
  })
  return changed ? next : anchors
}
