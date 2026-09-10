import { useEffect, useMemo, useRef, useState } from 'react'
import type { UserNodeParam } from '../../../user-nodes/types'
import { fetchBackendJson } from '../../../../lib/backendClient'
import { computeEndpointStats, type EndpointStats } from './vshaleStats'
import type { UserNodeScopeRow } from './resolveUserNodeScopeRows'

interface CurveDataResponse { depth: number[]; value: Array<number | null> }

export function useUserNodeScopeStats(rows: UserNodeScopeRow[], params: UserNodeParam[]) {
  const [byRow, setByRow] = useState<Record<string, Record<string, EndpointStats | null>>>({})
  const [globalByParam, setGlobalByParam] = useState<Record<string, EndpointStats | null>>({})
  const cache = useRef<Record<string, CurveDataResponse>>({})
  const numericParams = useMemo(() => params.filter((param) => param.type === 'number'), [params])
  const signature = useMemo(() => rows.map((row) => `${row.key}:${row.primaryCurveId ?? 'none'}:${Object.values(row.curveIds).join(',')}:${row.topMd ?? 'na'}:${row.baseMd ?? 'na'}`).join('|') + numericParams.map((param) => `${param.id}:${param.scope ?? 'default'}`).join('|'), [numericParams, rows])
  useEffect(() => {
    let alive = true
    if (numericParams.length === 0) { setByRow({}); setGlobalByParam({}); return }
    const loading: Record<string, Promise<CurveDataResponse>> = {}
    const getCurve = (curveId: string) => cache.current[curveId]
      ? Promise.resolve(cache.current[curveId])
      : (loading[curveId] ??= fetchBackendJson<CurveDataResponse>(`/curve-data/${curveId}?max_points=20000`).then((data) => (cache.current[curveId] = data, data)))
    Promise.all(rows.map(async (row) => [row.key, Object.fromEntries(await Promise.all(numericParams.map(async (param) => {
      const curveId = curveForParam(row, param)
      if (!curveId) return [param.id, null] as const
      const data = await getCurve(curveId)
      const values = data.depth.flatMap((depth, index) => (row.topMd == null || row.baseMd == null || (depth >= row.topMd && depth <= row.baseMd)) && data.value[index] != null ? [Number(data.value[index])] : [])
      return [param.id, computeEndpointStats(values)] as const
    }))) ] as const)).then((entries) => {
      if (!alive) return
      const paramValues = Object.fromEntries(numericParams.map((param) => [param.id, [] as number[]]))
      for (const row of rows) for (const param of numericParams) {
        const curveId = curveForParam(row, param)
        const data = curveId ? cache.current[curveId] : null
        if (!data) continue
        paramValues[param.id]?.push(...data.depth.flatMap((depth, index) => (row.topMd == null || row.baseMd == null || (depth >= row.topMd && depth <= row.baseMd)) && data.value[index] != null ? [Number(data.value[index])] : []))
      }
      setByRow(Object.fromEntries(entries))
      setGlobalByParam(Object.fromEntries(numericParams.map((param) => [param.id, computeEndpointStats(paramValues[param.id] ?? [])])))
    }).catch(() => { if (alive) { setByRow({}); setGlobalByParam({}) } })
    return () => { alive = false }
  }, [numericParams, rows, signature])
  return { byRow, globalByParam }
}

function curveForParam(row: UserNodeScopeRow, param: UserNodeParam) {
  return typeof param.scope === 'string' && param.scope.startsWith('input:')
    ? row.curveIds[param.scope.slice(6).trim()] ?? row.primaryCurveId
    : row.primaryCurveId
}
