import type { PicksResult, ProjectionResult, VendorResult } from './api'

/** Palette shared by every Sonic Lab view. */
export const SONIC_COLORS = {
  p: '#4dd0e1',
  s: '#ffd60a',
  background: '#0b1020',
  panel: '#0d1119',
  grid: 'rgba(120,140,170,0.28)',
  text: '#8494ab',
  trace: '#e8eef6',
  cursor: '#ffb74d',
} as const

export interface PickSample {
  s: number
  coh: number
  tau: number | null
}

export interface DepthPicks {
  P: PickSample | null
  S: PickSample | null
}

/**
 * Slowness profile at one depth: the maximum coherence over the in-band time
 * window for each slowness column. Matches `maxProf` in the standalone page.
 *
 * `values` is the API's row-major (time, slowness) map.
 */
export function maxProfile(
  values: Float32Array | null,
  rows: number,
  columns: number,
  inband: boolean[] | null,
): Float32Array | null {
  if (!values || rows <= 0 || columns <= 0) return null
  const profile = new Float32Array(columns)
  for (let column = 0; column < columns; column += 1) {
    let best = 0
    for (let row = 0; row < rows; row += 1) {
      if (inband && !inband[row]) continue
      const value = values[row * columns + column]
      if (value > best) best = value
    }
    profile[column] = best
  }
  return profile
}

/** Nearest pick sample at a depth; nulls stay gaps. */
export function pickAtDepth(picks: PicksResult | null, depth: number | null): DepthPicks {
  if (!picks || depth === null || picks.depth_m.length === 0) {
    return { P: null, S: null }
  }
  let lo = 0
  let hi = picks.depth_m.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (picks.depth_m[mid] <= depth) lo = mid
    else hi = mid
  }
  const index =
    Math.abs(picks.depth_m[lo] - depth) <= Math.abs(picks.depth_m[hi] - depth) ? lo : hi
  return {
    P: sample(
      picks.P_despiked[index] ?? picks.P[index],
      picks.P_coh[index],
      picks.P_tau[index],
    ),
    S: sample(
      picks.S_despiked[index] ?? picks.S[index],
      picks.S_coh[index],
      picks.S_tau[index],
    ),
  }
}

function sample(slowness: number | null, coherence: number | null, tau: number | null): PickSample | null {
  if (slowness === null || !Number.isFinite(slowness)) return null
  return {
    s: slowness,
    coh: coherence !== null && Number.isFinite(coherence) ? coherence : 0,
    tau: tau !== null && Number.isFinite(tau) ? tau : null,
  }
}

/** Nearest vendor curve sample at a depth. */
export function curveAtDepth(
  curve: (number | null)[] | undefined,
  depths: number[] | undefined,
  depth: number | null,
): number | null {
  if (!curve || !depths || !curve.length || !depths.length || depth === null) return null
  let lo = 0
  let hi = Math.min(curve.length, depths.length) - 1
  if (hi <= 0) {
    const only = curve[0]
    return only !== null && Number.isFinite(only) ? only : null
  }
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (depths[mid] <= depth) lo = mid
    else hi = mid
  }
  const index = Math.abs(depths[lo] - depth) <= Math.abs(depths[hi] - depth) ? lo : hi
  const value = curve[index]
  return value !== null && Number.isFinite(value) ? value : null
}

/** Reference-curve lookup used by maps and log tracks. */
export function vendorReferences(
  vendor: VendorResult | null,
  depth: number | null,
): { P: number | null; S: number | null } {
  if (!vendor) return { P: null, S: null }
  return {
    P: curveAtDepth(vendor.curves.dtco, vendor.depth_m, depth),
    S: curveAtDepth(vendor.curves.dtsm, vendor.depth_m, depth),
  }
}

/** Matplotlib's inferno, simplified to the reference page's ramp. */
export function inferno(t: number): [number, number, number] {
  const value = Math.min(1, Math.max(0, t))
  return [
    Math.round(255 * Math.min(1, 0.15 + 1.9 * Math.pow(value, 1.6) - 0.35 * value * value)),
    Math.round(255 * Math.min(1, 0.05 + 1.15 * Math.pow(value, 2.2))),
    Math.round(255 * Math.min(1, 0.6 * Math.pow(1 - value, 1.5) + 0.05)),
  ]
}

/** Rank used by the right-hand log tracks and map cards. */
export function availableModes(
  summaryModes: Record<string, unknown> | undefined,
  runMode: string | undefined,
): ('R' | 'T')[] {
  if (summaryModes && Object.keys(summaryModes).length > 0) {
    return (['R', 'T'] as const).filter((mode) => mode in summaryModes)
  }
  if (runMode === 'RT') return ['R', 'T']
  return runMode === 'T' ? ['T'] : ['R']
}

/** Image rows for a projection, with the palette baked in. */
export function projectionImage(
  projection: ProjectionResult | null,
  coherenceThreshold: number,
  gamma: number,
): { width: number; height: number; data: Uint8ClampedArray } | null {
  if (!projection) return null
  const [rows, columns] = projection.shape
  if (rows <= 0 || columns <= 0) return null
  const values = decodeProjection(projection.values_b64)
  const data = new Uint8ClampedArray(rows * columns * 4)
  const floor = coherenceThreshold
  const span = Math.max(1e-6, 1 - floor)
  for (let index = 0; index < rows * columns; index += 1) {
    const raw = values[index] / 255
    let value = (raw - floor) / span
    value = value <= 0 ? 0 : Math.pow(Math.min(1, value), gamma)
    const [r, g, b] = inferno(value)
    const offset = index * 4
    data[offset] = r
    data[offset + 1] = g
    data[offset + 2] = b
    data[offset + 3] = 255
  }
  return { width: columns, height: rows, data }
}

function decodeProjection(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}
