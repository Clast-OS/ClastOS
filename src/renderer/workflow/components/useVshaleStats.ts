import { useEffect, useMemo, useState } from 'react'
import { fetchBackendJson } from '../../lib/backendClient'
import type { VshalePreviewRow } from './vshaleConfig'
import { computeEndpointStats, type EndpointStats } from './vshaleStats'

interface CurveDataResponse { depth: number[]; value: Array<number | null> }

export function useVshaleStats(rows: VshalePreviewRow[]) {
  const [byRow, setByRow] = useState<Record<string, EndpointStats | null>>({})
  const [allValues, setAllValues] = useState<number[]>([])
  useEffect(() => {
    let alive = true
    Promise.all(rows.map(async (row) => {
      const data = await fetchBackendJson<CurveDataResponse>(`/curve-data/${row.grCurveId}?max_points=20000`)
      const values = data.depth.flatMap((depth, index) => (row.topMd == null || row.baseMd == null || (depth >= row.topMd && depth <= row.baseMd)) && data.value[index] != null ? [Number(data.value[index])] : [])
      return [row.key, computeEndpointStats(values), values] as const
    })).then((entries) => { if (alive) { setByRow(Object.fromEntries(entries.map(([key, stats]) => [key, stats]))); setAllValues(entries.flatMap(([, , values]) => values)) } }).catch(() => { if (alive) { setByRow({}); setAllValues([]) } })
    return () => { alive = false }
  }, [rows])
  const globalStats = useMemo(() => computeEndpointStats(allValues), [allValues])
  return { byRow, globalStats }
}
