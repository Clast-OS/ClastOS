import { useEffect, useRef } from 'react'

import { SONIC_COLORS, inferno, type DepthPicks } from '../sonicDisplay'
import type { StcParams } from '../types'

interface HeatmapCanvasProps {
  values: Float32Array | null
  slowness: number[]
  times: number[]
  inband: boolean[]
  params: StcParams
  picks: DepthPicks | null
  references: { P: number | null; S: number | null }
  label: string
  gamma: number
  emptyMessage: string
}

/**
 * Slowness/time coherence map, drawn like the standalone page: slowness on Y
 * (fast at the bottom), time on X, inferno contrast with contours at 0.6/0.75/
 * 0.9 and the head-wave search band boxed in green.
 */
export default function HeatmapCanvas({
  values,
  slowness,
  times,
  inband,
  params,
  picks,
  references,
  label,
  gamma,
  emptyMessage,
}: HeatmapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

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

      const ns = slowness.length
      const nt = times.length
      if (!values || ns < 2 || nt < 2) {
        ctx.fillStyle = SONIC_COLORS.text
        ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
        ctx.fillText(emptyMessage, 12, 22)
        return
      }

      const left = 42
      const top = 8
      const right = 8
      const bottom = 18
      const plotW = Math.max(1, width - left - right)
      const plotH = Math.max(1, height - top - bottom)
      const xForTime = (time: number) =>
        left + ((time - times[0]) / Math.max(1e-6, times[nt - 1] - times[0])) * plotW
      const yForSlowness = (value: number) =>
        top + ((slowness[ns - 1] - value) / Math.max(1e-6, slowness[ns - 1] - slowness[0])) * plotH

      const image = ctx.createImageData(nt, ns)
      const floor = params.cohThr
      const span = Math.max(1e-6, 1 - floor)
      for (let si = 0; si < ns; si += 1) {
        for (let ti = 0; ti < nt; ti += 1) {
          const raw = values[ti * ns + si]
          let value = (raw - floor) / span
          value = value <= 0 ? 0 : Math.pow(Math.min(1, value), gamma)
          const [r, g, b] = inferno(value)
          const offset = ((ns - 1 - si) * nt + ti) * 4
          image.data[offset] = r
          image.data[offset + 1] = g
          image.data[offset + 2] = b
          image.data[offset + 3] = 255
        }
      }
      const offscreen = document.createElement('canvas')
      offscreen.width = nt
      offscreen.height = ns
      offscreen.getContext('2d')?.putImageData(image, 0, 0)
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(offscreen, left, top, plotW, plotH)

      // Detected coherence peak for this depth, drawn even before a full STC run.
      let peakSi = 0
      let peakTi = 0
      let peakValue = -Infinity
      for (let si = 0; si < ns; si += 1) {
        for (let ti = 0; ti < nt; ti += 1) {
          if (inband.length === nt && !inband[ti]) continue
          const value = values[ti * ns + si]
          if (value > peakValue) {
            peakValue = value
            peakSi = si
            peakTi = ti
          }
        }
      }
      const peakSlowness = slowness[peakSi]
      const peakTime = times[peakTi]
      if (Number.isFinite(peakSlowness) && Number.isFinite(peakTime)) {
        const x = xForTime(peakTime)
        const y = yForSlowness(peakSlowness)
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'
        ctx.setLineDash([2, 3])
        ctx.beginPath()
        ctx.moveTo(left, y)
        ctx.lineTo(left + plotW, y)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.fillStyle = 'rgba(0,0,0,0.9)'
        ctx.beginPath()
        ctx.arc(x, y, 4, 0, Math.PI * 2)
        ctx.fill()
      }

      const bandStart = params.gridTMin + params.sbOff
      const bandEnd = bandStart + params.sbW
      ctx.strokeStyle = 'rgba(0,255,120,0.8)'
      ctx.setLineDash([6, 4])
      const x0 = xForTime(Math.max(times[0], bandStart))
      const x1 = xForTime(Math.min(times[nt - 1], bandEnd))
      ctx.strokeRect(Math.min(x0, x1), top, Math.abs(x1 - x0), plotH)
      ctx.setLineDash([])

      const xForGridIndex = (index: number) =>
        xForTime(times[0] + (index / Math.max(1, nt - 1)) * (times[nt - 1] - times[0]))
      const yForGridIndex = (index: number) =>
        yForSlowness(
          slowness[0] + (index / Math.max(1, ns - 1)) * (slowness[ns - 1] - slowness[0]),
        )
      drawContours(ctx, values, ns, nt, xForGridIndex, yForGridIndex)

      const gate = (pick: DepthPicks['P'], color: string) => {
        if (!pick || pick.tau === null) return
        // Reference gate: a 2220 us time window by the slowness gate width.
        const w = (2220 / Math.max(1e-6, times[nt - 1] - times[0])) * plotW
        const h = (params.sGateW / Math.max(1e-6, slowness[ns - 1] - slowness[0])) * plotH
        const x = xForTime(pick.tau)
        const y = yForSlowness(pick.s)
        ctx.strokeStyle = color
        ctx.strokeRect(x - w / 2, y - h / 2, w, h)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(x, y, 3.5, 0, Math.PI * 2)
        ctx.fill()
      }
      gate(picks?.P ?? null, SONIC_COLORS.p)
      gate(picks?.S ?? null, SONIC_COLORS.s)

      const peakLine = (pick: DepthPicks['P'], color: string) => {
        if (!pick || !Number.isFinite(pick.s)) return
        const y = yForSlowness(pick.s)
        ctx.strokeStyle = color
        ctx.globalAlpha = 0.9
        ctx.setLineDash([4, 3])
        ctx.beginPath()
        ctx.moveTo(left, y)
        ctx.lineTo(left + plotW, y)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.globalAlpha = 1
      }
      peakLine(picks?.P ?? null, SONIC_COLORS.p)
      peakLine(picks?.S ?? null, SONIC_COLORS.s)

      ctx.font = '9px ui-sans-serif, system-ui, sans-serif'
      ctx.fillStyle = SONIC_COLORS.text
      for (let index = 0; index < nt; index += Math.max(1, Math.floor(nt / 6))) {
        ctx.fillText(times[index].toFixed(0), xForTime(times[index]) - 10, height - 4)
      }
      for (let value = Math.ceil(slowness[0] / 50) * 50; value <= slowness[ns - 1]; value += 50) {
        ctx.fillText(String(value), 2, yForSlowness(value) + 3)
      }

      referenceLine(ctx, yForSlowness, references.P, SONIC_COLORS.p, `DTCO~${references.P?.toFixed(0) ?? '—'}`, left, plotW)
      referenceLine(ctx, yForSlowness, references.S, SONIC_COLORS.s, `DTSM~${references.S?.toFixed(0) ?? '—'}`, left, plotW)

      ctx.fillStyle = SONIC_COLORS.text
      ctx.fillText(label, left + 4, top + 11)
      if (inband.length !== nt) {
        ctx.fillStyle = 'rgba(255,183,77,0.85)'
        ctx.fillText('time mask differs from grid', left + 4, top + 23)
      }
    }

    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [emptyMessage, gamma, inband, label, params, picks, references, slowness, times, values])

  return <canvas ref={canvasRef} className="block h-full w-full" />
}

function referenceLine(
  ctx: CanvasRenderingContext2D,
  yFor: (value: number) => number,
  value: number | null,
  color: string,
  label: string,
  left: number,
  plotW: number,
) {
  if (value === null) return
  ctx.strokeStyle = color
  ctx.globalAlpha = 0.55
  ctx.setLineDash([4, 3])
  ctx.beginPath()
  ctx.moveTo(left, yFor(value))
  ctx.lineTo(left + plotW, yFor(value))
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = 1
  ctx.fillStyle = color
  ctx.fillText(label, 12, yFor(value) + 3)
}

/** Marching-squares contours, same levels as the standalone page. */
function drawContours(
  ctx: CanvasRenderingContext2D,
  values: Float32Array,
  ns: number,
  nt: number,
  xForGridIndex: (index: number) => number,
  yForGridIndex: (index: number) => number,
) {
  let peak = 0
  for (let index = 0; index < ns * nt; index += 1) {
    if (values[index] > peak) peak = values[index]
  }
  if (peak < 0.05) return
  const segments: [number, number][][] = []
  for (const level of [0.6, 0.75, 0.9]) {
    if (level > peak) continue
    for (const segment of isoLevel(values, ns, nt, level)) segments.push(segment)
  }
  if (segments.length === 0) return
  for (const [width, color] of [
    [2.4, 'rgba(0,0,0,0.65)'],
    [1, 'rgba(255,255,255,0.85)'],
  ] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (const segment of segments) {
      ctx.moveTo(xForGridIndex(segment[0][1]), yForGridIndex(segment[0][0]))
      ctx.lineTo(xForGridIndex(segment[1][1]), yForGridIndex(segment[1][0]))
    }
    ctx.stroke()
  }
  ctx.lineWidth = 1
}

function isoLevel(
  values: Float32Array,
  ns: number,
  nt: number,
  level: number,
): [number, number][][] {
  const at = (si: number, ti: number) => values[ti * ns + si]
  const cross = (i1: number, j1: number, i2: number, j2: number): [number, number] => {
    const a = at(i1, j1) - level
    const b = at(i2, j2) - level
    const t = a / (a - b)
    return [i1 + (i2 - i1) * t, j1 + (j2 - j1) * t]
  }
  const out: [number, number][][] = []
  for (let si = 0; si < ns - 1; si += 1) {
    for (let ti = 0; ti < nt - 1; ti += 1) {
      const corners = [
        at(si, ti) - level,
        at(si, ti + 1) - level,
        at(si + 1, ti + 1) - level,
        at(si + 1, ti) - level,
      ]
      const inside = corners.map((value) => value > 0)
      const count = inside.filter(Boolean).length
      if (count === 0 || count === 4) continue
      const top = () => cross(si, ti, si, ti + 1)
      const right = () => cross(si, ti + 1, si + 1, ti + 1)
      const bottom = () => cross(si + 1, ti, si + 1, ti + 1)
      const left = () => cross(si, ti, si + 1, ti)
      if (count === 1 || count === 3) {
        const single = count === 1 ? inside.indexOf(true) : inside.indexOf(false)
        if (single === 0) out.push([left(), top()])
        else if (single === 1) out.push([top(), right()])
        else if (single === 2) out.push([right(), bottom()])
        else out.push([bottom(), left()])
      } else if (inside[0] && inside[1]) out.push([left(), right()])
      else if (inside[2] && inside[3]) out.push([left(), right()])
      else if (inside[0] && inside[3]) out.push([top(), bottom()])
      else if (inside[1] && inside[2]) out.push([top(), bottom()])
      else {
        const mean = (corners[0] + corners[1] + corners[2] + corners[3]) / 4
        if ((inside[0] && mean > 0) || (inside[1] && mean <= 0)) {
          out.push([left(), top()])
          out.push([right(), bottom()])
        } else {
          out.push([top(), right()])
          out.push([bottom(), left()])
        }
      }
    }
  }
  return out
}
