import { fetchBackendJson } from '../../lib/backendClient'
import type { CurveSeries } from './types'

const CURVE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const cache = new Map<string, Promise<CurveSeries>>()

/**
 * Fetch one curve series for the live preview (downsampled server-side).
 *
 * Curve ids are UUIDs (the backend route enforces it), so a non-UUID id means
 * a stale reference slipped into the config. Fail fast with an actionable
 * message instead of a doomed request and an opaque 422.
 *
 * Results are memoised per (id, max_points) so dropping or re-picking a curve
 * that ClastOS already fetched does not re-pay the whole request + SVG parse.
 */
export async function fetchCurveSeries(curveId: string, maxPoints: number): Promise<CurveSeries> {
  if (!CURVE_ID_PATTERN.test(curveId)) {
    throw new Error(`Curve reference "${curveId}" is no longer valid — re-pick the curve.`)
  }
  const key = `${curveId}:${maxPoints}`
  const cached = cache.get(key)
  if (cached) return cached
  const promise = fetchBackendJson<CurveSeries>(`/curve-data/${curveId}?max_points=${maxPoints}`)
    .catch((error) => { cache.delete(key); throw error })
  cache.set(key, promise)
  return promise
}
