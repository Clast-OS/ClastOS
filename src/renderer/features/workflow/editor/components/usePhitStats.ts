import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchBackendJson } from '../../../../lib/backendClient'
import type { PhitPreviewRow } from './phitConfig'

interface CurveDataResponse { depth: number[]; value: Array<number | null> }
export interface PhitRowStats { pairedCount: number; densityCount: number; neutronCount: number }

export function usePhitStats(rows: PhitPreviewRow[], tolerance: number) {
  const [byRow, setByRow] = useState<Record<string, PhitRowStats | null>>({})
  const cache = useRef<Record<string, CurveDataResponse>>({})
  const rowSignature = useMemo(
    () => rows.map((row) => `${row.key}:${row.densityCurveId}:${row.neutronCurveId}:${row.topMd ?? 'na'}:${row.baseMd ?? 'na'}`).join('|'),
    [rows],
  )
  const requestRows = useMemo(() => rows, [rowSignature])
  useEffect(() => {
    let alive = true
    const loading: Record<string, Promise<CurveDataResponse>> = {}
    const getCurve = (curveId: string) => cache.current[curveId]
      ? Promise.resolve(cache.current[curveId])
      : (loading[curveId] ??= fetchBackendJson<CurveDataResponse>(`/curve-data/${curveId}?max_points=20000`).then((data) => (cache.current[curveId] = data, data)))
    const inZone = (row: PhitPreviewRow, depth: number) => row.topMd == null || row.baseMd == null || (depth >= row.topMd && depth <= row.baseMd)
    Promise.all(requestRows.map(async (row) => {
      const [density, neutron] = await Promise.all([getCurve(row.densityCurveId), getCurve(row.neutronCurveId)])
      const densityPts = density.depth.flatMap((depth, index) => inZone(row, depth) && density.value[index] != null ? [{ depth, value: Number(density.value[index]) }] : [])
      const neutronPts = neutron.depth.flatMap((depth, index) => inZone(row, depth) && neutron.value[index] != null ? [{ depth, value: Number(neutron.value[index]) }] : [])
      let paired = 0
      for (const point of densityPts) {
        let best = Infinity
        for (const other of neutronPts) {
          const gap = Math.abs(other.depth - point.depth)
          if (gap < best) best = gap
          if (best === 0) break
        }
        if (best <= tolerance) paired += 1
      }
      return [row.key, { pairedCount: paired, densityCount: densityPts.length, neutronCount: neutronPts.length }] as const
    })).then((entries) => { if (alive) setByRow(Object.fromEntries(entries)) }).catch(() => { if (alive) setByRow({}) })
    return () => { alive = false }
  }, [requestRows, tolerance])
  return { byRow }
}
