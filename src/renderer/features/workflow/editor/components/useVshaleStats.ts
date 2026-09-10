import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchBackendJson } from '../../../../lib/backendClient'
import type { VshalePreviewRow } from './vshaleConfig'
import { computeEndpointStats, type EndpointStats } from './vshaleStats'

interface CurveDataResponse { depth: number[]; value: Array<number | null> }

export function useVshaleStats(rows: VshalePreviewRow[]) {
  const [byRow, setByRow] = useState<Record<string, EndpointStats | null>>({})
  const [allValues, setAllValues] = useState<number[]>([])
  const cache = useRef<Record<string, CurveDataResponse>>({})
  const rowSignature = useMemo(() => rows.map((row) => `${row.key}:${row.grCurveId}:${row.topMd ?? 'na'}:${row.baseMd ?? 'na'}`).join('|'), [rows])
  const requestRows = useMemo(() => rows, [rowSignature])
  useEffect(() => {
    let alive = true
    const loading: Record<string, Promise<CurveDataResponse>> = {}
    const getCurve = (curveId: string) => cache.current[curveId]
      ? Promise.resolve(cache.current[curveId])
      : (loading[curveId] ??= fetchBackendJson<CurveDataResponse>(`/curve-data/${curveId}?max_points=20000`).then((data) => (cache.current[curveId] = data, data)))
    Promise.all(requestRows.map(async (row) => {
      const data = await getCurve(row.grCurveId)
      const values = data.depth.flatMap((depth, index) => (row.topMd == null || row.baseMd == null || (depth >= row.topMd && depth <= row.baseMd)) && data.value[index] != null ? [Number(data.value[index])] : [])
      return [row.key, computeEndpointStats(values), values] as const
    })).then((entries) => { if (alive) { setByRow(Object.fromEntries(entries.map(([key, stats]) => [key, stats]))); setAllValues(entries.flatMap(([, , values]) => values)) } }).catch(() => { if (alive) { setByRow({}); setAllValues([]) } })
    return () => { alive = false }
  }, [requestRows])
  const globalStats = useMemo(() => computeEndpointStats(allValues), [allValues])
  return { byRow, globalStats }
}
