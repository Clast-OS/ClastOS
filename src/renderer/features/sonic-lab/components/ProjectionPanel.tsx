import { useEffect, useMemo, useRef } from 'react'

import { decodeArray, type CoherenceMapResult, type PicksResult } from '../api'
import { SONIC_COLORS, maxProfile, pickAtDepth, type DepthPicks, type PickSample } from '../sonicDisplay'
import type { StcParams } from '../types'

interface ProjectionPanelProps {
  map: CoherenceMapResult | null
  params: StcParams
  picks: Record<'R' | 'T', PicksResult | null>
  references: { P: number | null; S: number | null }
  mode: 'R' | 'T'
  onModeChange: (mode: 'R' | 'T') => void
  depth: number | null
  stale: boolean
}

/**
 * Slowness/coherence profile at the selected depth, with the P and S bands
 * shaded and the live pick values called out. This is the reference page's
 * "Projection ρ(s)" card without the vendor overlays.
 */
export default function ProjectionPanel({
  map,
  params,
  picks,
  references,
  mode,
  onModeChange,
  depth,
  stale,
}: ProjectionPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const values = useMemo(() => (map ? (decodeArray(map.map) as Float32Array) : null), [map])
  const profile = useMemo(
    () => maxProfile(values, map?.times.length ?? 0, map?.slowness.length ?? 0, map?.inband ?? null),
    [map, values],
  )
  const current = useMemo<DepthPicks>(
    () => pickAtDepth(picks[mode], depth),
    [depth, mode, picks],
  )
  const all = useMemo(
    () => ({
      R: pickAtDepth(picks.R, depth),
      T: pickAtDepth(picks.T, depth),
    }),
    [depth, picks],
  )
  const rows = useMemo(
    () => [
      { label: 'R·P', sample: all.R.P, reference: references.P },
      { label: 'R·S', sample: all.R.S, reference: references.S },
      { label: 'T·P', sample: all.T.P, reference: references.P },
      { label: 'T·S', sample: all.T.S, reference: references.S },
    ],
    [all, references],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) return

    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const width = Math.max(1, parent.clientWidth)
      const height = Math.max(1, parent.clientHeight)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = SONIC_COLORS.background
      ctx.fillRect(0, 0, width, height)

      const left = 40
      const top = 8
      const right = 10
      const bottom = 18
      const plotW = Math.max(1, width - left - right)
      const plotH = Math.max(1, height - top - bottom)
      ctx.font = '9px ui-sans-serif, system-ui, sans-serif'

      if (!profile || !map) {
        ctx.fillStyle = SONIC_COLORS.text
        ctx.fillText('No coherence profile at this depth yet.', 12, 22)
        return
      }
      const ns = profile.length
      const s0 = map.slowness[0]
      const s1 = map.slowness[ns - 1]
      const xFor = (value: number) => left + ((value - s0) / Math.max(1e-6, s1 - s0)) * plotW
      const yFor = (value: number) => top + (1 - value) * plotH

      ctx.strokeStyle = SONIC_COLORS.grid
      ctx.fillStyle = SONIC_COLORS.text
      for (let level = 0; level <= 1; level += 0.25) {
        ctx.beginPath()
        ctx.moveTo(left, yFor(level))
        ctx.lineTo(left + plotW, yFor(level))
        ctx.stroke()
        ctx.fillText(level.toFixed(2), 4, yFor(level) + 3)
      }

      const clampX = (value: number) => Math.max(left, Math.min(left + plotW, xFor(value)))
      const pBandX0 = clampX(params.pMin)
      const pBandX1 = clampX(params.pMax)
      const sBandX0 = clampX(params.sMin)
      const sBandX1 = clampX(params.sMax)
      ctx.fillStyle = 'rgba(77,208,225,0.12)'
      ctx.fillRect(pBandX0, top, Math.max(0, pBandX1 - pBandX0), plotH)
      ctx.fillStyle = 'rgba(255,214,10,0.10)'
      ctx.fillRect(sBandX0, top, Math.max(0, sBandX1 - sBandX0), plotH)

      ctx.strokeStyle = '#ff5d5d'
      ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.moveTo(left, yFor(params.cohThr))
      ctx.lineTo(left + plotW, yFor(params.cohThr))
      ctx.stroke()
      ctx.setLineDash([])

      ctx.strokeStyle = SONIC_COLORS.trace
      ctx.lineWidth = 1.6
      ctx.beginPath()
      for (let index = 0; index < ns; index += 1) {
        const x = xFor(map.slowness[index])
        const y = yFor(Math.min(1, Math.max(0, profile[index])))
        if (index === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.lineWidth = 1

      dot(ctx, current.P, xFor, yFor, SONIC_COLORS.p)
      dot(ctx, current.S, xFor, yFor, SONIC_COLORS.s)

      ctx.fillStyle = SONIC_COLORS.text
      ctx.textAlign = 'center'
      for (let value = Math.ceil(s0 / 50) * 50; value <= s1; value += 50) {
        const x = Math.max(left + 12, Math.min(width - right - 12, xFor(value)))
        ctx.fillText(String(value), x, height - 4)
      }
      ctx.textAlign = 'left'
      ctx.fillStyle = SONIC_COLORS.p
      ctx.fillText('P band', pBandX0 + 3, top + 10)
      ctx.fillStyle = SONIC_COLORS.s
      ctx.fillText('S band', sBandX0 + 3, top + 22)
      ctx.fillStyle = SONIC_COLORS.text
      ctx.fillText(`${mode}-mode · ${depth?.toFixed(2) ?? '—'} m`, left + plotW - 82, top + 10)
    }

    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [current.P, current.S, depth, map, mode, params, profile])

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        {(['R', 'T'] as const).map((entry) => (
          <button
            key={entry}
            type="button"
            className={`rounded border px-2 py-0.5 text-[10px] ${
              mode === entry
                ? 'border-sky-500 bg-sky-900/40 text-sky-200'
                : 'border-slate-700 text-slate-400 hover:border-slate-500'
            }`}
            onClick={() => onModeChange(entry)}
          >
            {entry}
          </button>
        ))}
        <span className="ml-2 text-[10px] text-slate-500">
          {stale ? 'picks are from the last run — reprocess to refresh' : 'coherence profile'}
        </span>
      </div>
      <div className="h-[190px] w-full">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
      <div className="flex flex-wrap gap-1.5 text-[10px]">
        {rows.map((row) => (
          <Badge
            key={row.label}
            label={row.label}
            sample={row.sample}
            reference={row.reference}
            threshold={params.cohThr}
            tolerance={params.rtTol}
          />
        ))}
      </div>
      <table className="w-full border-collapse text-[10px]">
        <thead className="text-slate-500">
          <tr>
            <th className="text-left font-medium">pick</th>
            <th className="text-right font-medium">s (µs/ft)</th>
            <th className="text-right font-medium">ρ</th>
            <th className="text-right font-medium">τ (µs)</th>
            <th className="text-right font-medium">DTCO/DTSM</th>
            <th className="text-right font-medium">Δ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const delta =
              row.sample && row.reference !== null ? row.sample.s - row.reference : null
            return (
              <tr key={row.label} className="border-t border-slate-800/60">
                <td className="py-0.5 text-slate-400">{row.label}</td>
                <td className="py-0.5 text-right font-mono text-slate-200">{fmt(row.sample?.s)}</td>
                <td className="py-0.5 text-right font-mono text-slate-400">{fmt(row.sample?.coh, 3)}</td>
                <td className="py-0.5 text-right font-mono text-slate-400">{fmt(row.sample?.tau, 0)}</td>
                <td className="py-0.5 text-right font-mono text-slate-500">{fmt(row.reference)}</td>
                <td
                  className={`py-0.5 text-right font-mono ${
                    delta === null ? 'text-slate-600' : Math.abs(delta) <= params.rtTol ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {fmt(delta)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function dot(
  ctx: CanvasRenderingContext2D,
  sample: PickSample | null,
  xFor: (value: number) => number,
  yFor: (value: number) => number,
  color: string,
) {
  if (!sample) return
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(xFor(sample.s), yFor(Math.min(1, Math.max(0, sample.coh))), 4, 0, Math.PI * 2)
  ctx.fill()
}

function Badge({
  label,
  sample,
  reference,
  threshold,
  tolerance,
}: {
  label: string
  sample: PickSample | null
  reference: number | null
  threshold: number
  tolerance: number
}) {
  const within =
    sample && reference !== null
      ? Math.abs(sample.s - reference) <= tolerance
      : sample
        ? sample.coh >= threshold
        : false
  const tone = !sample
    ? 'bg-slate-800 text-slate-400'
    : within
      ? 'bg-emerald-900/60 text-emerald-300'
      : 'bg-rose-900/60 text-rose-300'
  return (
    <span className={`rounded-full px-2 py-0.5 font-medium ${tone}`}>
      {label} {sample ? sample.s.toFixed(1) : 'gap'}
    </span>
  )
}

function fmt(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined || !Number.isFinite(value) ? '—' : value.toFixed(digits)
}
