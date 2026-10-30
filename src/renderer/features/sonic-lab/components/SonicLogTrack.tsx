import { useEffect, useMemo, useRef } from 'react'

import type { PicksResult, ProjectionResult, VendorResult } from '../api'
import { SONIC_COLORS, projectionImage } from '../sonicDisplay'
import type { StcParams } from '../types'

interface SonicLogTrackProps {
  projection: ProjectionResult | null
  picks: PicksResult | null
  vendor: VendorResult | null
  params: StcParams
  gamma: number
  depthMin: number
  depthMax: number
  /** Bottom of the shared earth depth axis (R and T use the same axis). */
  axisDepthMax: number
  selectedDepth: number | null
  onSeek: (depth: number) => void
  depthWindow?: number | null
  onDepthWindowChange?: (value: number | null) => void
  emptyMessage: string
}

/**
 * Continuous depth track: coherence image, P/S pick traces, vendor reference
 * curves, and a draggable cursor. R and T share one earth axis: both modes are
 * drawn at the depth the backend committed (the frame TDEP index), so the log
 * track always agrees with the curves saved in the project database.
 */
export default function SonicLogTrack({
  projection,
  picks,
  vendor,
  params,
  gamma,
  depthMin,
  depthMax,
  axisDepthMax,
  selectedDepth,
  onSeek,
  depthWindow = null,
  onDepthWindowChange,
  emptyMessage,
}: SonicLogTrackProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const dragging = useRef(false)
  const onSeekRef = useRef(onSeek)
  onSeekRef.current = onSeek
  const heatmap = useMemo(() => {
    const image = projectionImage(projection, params.cohThr, gamma)
    if (!image) return null
    const offscreen = document.createElement('canvas')
    offscreen.width = image.width
    offscreen.height = image.height
    const context = offscreen.getContext('2d')
    if (!context) return null
    const pixels = context.createImageData(image.width, image.height)
    pixels.data.set(image.data)
    for (let index = 3; index < pixels.data.length; index += 4) pixels.data[index] = 190
    context.putImageData(pixels, 0, 0)
    return offscreen
  }, [gamma, params.cohThr, projection])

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
      ctx.fillStyle = SONIC_COLORS.panel
      ctx.fillRect(0, 0, width, height)

      const left = 22
      const top = 8
      const right = 6
      const bottom = 18
      const plotW = Math.max(1, width - left - right)
      const plotH = Math.max(1, height - top - bottom)
      const axisMax = Math.max(axisDepthMax, depthMax)
      const axisSpan = Math.max(1e-6, axisMax - depthMin)
      const yFor = (depth: number) => top + ((depth - depthMin) / axisSpan) * plotH

      ctx.strokeStyle = SONIC_COLORS.grid
      ctx.fillStyle = SONIC_COLORS.text
      ctx.font = '9px ui-sans-serif, system-ui, sans-serif'
      const targetTicks = Math.max(8, Math.min(24, Math.floor(plotH / 28)))
      const rawStep = axisSpan / targetTicks
      const magnitude = 10 ** Math.floor(Math.log10(Math.max(1e-6, rawStep)))
      const normalised = rawStep / magnitude
      const gridStep =
        (normalised <= 1.5 ? 1 : normalised <= 3 ? 2 : normalised <= 7 ? 5 : 10) * magnitude
      for (let depth = Math.ceil(depthMin / gridStep) * gridStep; depth <= axisMax; depth += gridStep) {
        const y = yFor(depth)
        ctx.beginPath()
        ctx.moveTo(left, y)
        ctx.lineTo(width - right, y)
        ctx.stroke()
        const label = gridStep < 1 ? depth.toFixed(2) : String(Math.round(depth))
        ctx.fillText(label, 1, y + 3)
      }

      if (!projection) {
        ctx.fillStyle = SONIC_COLORS.text
        ctx.fillText(emptyMessage, left + 4, top + 14)
      } else if (heatmap && projection.slowness.length > 1) {
        const first = projection.depth_m[0]
        const last = projection.depth_m[projection.depth_m.length - 1]
        const y0 = yFor(first)
        const y1 = yFor(last)
        ctx.imageSmoothingEnabled = true
        ctx.drawImage(heatmap, left, Math.min(y0, y1), plotW, Math.abs(y1 - y0))
      }

      const slowness = projection?.slowness ?? []
      const s0 = slowness[0] ?? 0
      const s1 = slowness[slowness.length - 1] ?? 1
      const xFor = (value: number) =>
        left + ((value - s0) / Math.max(1e-6, s1 - s0)) * plotW

      if (projection) {
        const peakDots = (values: (number | null)[] | null, depths: (number | null)[] | null, color: string) => {
          if (!values || !depths) return
          ctx.fillStyle = color
          const count = Math.min(values.length, depths.length)
          for (let index = 0; index < count; index += 1) {
            const value = values[index]
            const depth = depths[index]
            if (value === null || depth === null || !Number.isFinite(value) || !Number.isFinite(depth)) continue
            const x = xFor(Math.min(s1, Math.max(s0, value)))
            const y = yFor(depth)
            ctx.beginPath()
            ctx.arc(x, y, 2.5, 0, Math.PI * 2)
            ctx.fill()
          }
        }
        peakDots(picks?.P_despiked ?? picks?.P ?? null, picks?.depth_m ?? null, SONIC_COLORS.p)
        peakDots(picks?.S_despiked ?? picks?.S ?? null, picks?.depth_m ?? null, SONIC_COLORS.s)

        trace(ctx, picks?.P_despiked ?? picks?.P ?? null, picks?.depth_m ?? null, xFor, yFor, s0, s1, 3.6, '#ffffff', false)
        trace(ctx, picks?.P_despiked ?? picks?.P ?? null, picks?.depth_m ?? null, xFor, yFor, s0, s1, 1.8, '#000000', false)
        trace(ctx, picks?.S_despiked ?? picks?.S ?? null, picks?.depth_m ?? null, xFor, yFor, s0, s1, 3.6, '#ffffff', false)
        trace(ctx, picks?.S_despiked ?? picks?.S ?? null, picks?.depth_m ?? null, xFor, yFor, s0, s1, 1.8, '#000000', false)

        if (vendor) {
          trace(ctx, vendor.curves.dtco ?? null, vendor.depth_m, xFor, yFor, s0, s1, 1.1, SONIC_COLORS.p, true)
          trace(ctx, vendor.curves.dtsm ?? null, vendor.depth_m, xFor, yFor, s0, s1, 1.1, SONIC_COLORS.s, true)
        }
      }

      ctx.fillStyle = SONIC_COLORS.text
      ctx.textAlign = 'center'
      const slownessTick = plotW < 280 ? 100 : 50
      for (let value = Math.ceil(s0 / slownessTick) * slownessTick; value <= s1; value += slownessTick) {
        const x = Math.max(left + 12, Math.min(width - 12, xFor(value)))
        ctx.fillText(String(value), x, height - 4)
      }
      ctx.textAlign = 'left'

      if (selectedDepth !== null) {
        const y = yFor(selectedDepth)
        ctx.strokeStyle = SONIC_COLORS.cursor
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
        ctx.lineWidth = 1
      }
    }

    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [axisDepthMax, depthMax, depthMin, emptyMessage, heatmap, picks, projection, selectedDepth, vendor])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const handler = (event: WheelEvent) => {
      event.preventDefault()
      if (event.shiftKey && onDepthWindowChange) {
        const windows: Array<number | null> = [null, 50, 100, 200, 500]
        const index = windows.indexOf(depthWindow ?? null)
        const nextIndex = Math.max(
          0,
          Math.min(windows.length - 1, index + (event.deltaY > 0 ? 1 : -1)),
        )
        onDepthWindowChange(windows[nextIndex])
        return
      }
      const step = Math.max(0.1, (depthMax - depthMin) / 200)
      const base = selectedDepth ?? depthMin
      const next = Math.min(depthMax, Math.max(depthMin, base + (event.deltaY > 0 ? step : -step)))
      onSeek(next)
    }
    canvas.addEventListener('wheel', handler, { passive: false })
    return () => canvas.removeEventListener('wheel', handler)
  }, [depthMax, depthMin, depthWindow, onDepthWindowChange, onSeek, selectedDepth])

  const seek = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const plotTop = 8
    const plotBottom = 18
    const fraction = Math.min(
      1,
      Math.max(0, (event.clientY - rect.top - plotTop) / Math.max(1, rect.height - plotTop - plotBottom)),
    )
    const axisMax = Math.max(axisDepthMax, depthMax)
    const earth = depthMin + fraction * Math.max(1e-6, axisMax - depthMin)
    const depth = Math.min(depthMax, Math.max(depthMin, earth))
    onSeekRef.current(depth)
  }

  return (
    <canvas
      ref={canvasRef}
      className="block h-full w-full cursor-ns-resize touch-none"
      onPointerDown={(event) => {
        dragging.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
        seek(event)
      }}
      onPointerMove={(event) => {
        if (dragging.current) seek(event)
      }}
      onPointerUp={(event) => {
        dragging.current = false
        event.currentTarget.releasePointerCapture(event.pointerId)
      }}
    />
  )
}

function trace(
  ctx: CanvasRenderingContext2D,
  values: (number | null)[] | null,
  depths: number[] | null,
  xFor: (value: number) => number,
  yFor: (depth: number) => number,
  s0: number,
  s1: number,
  width: number,
  color: string,
  dashed: boolean,
) {
  if (!values || !depths) return
  ctx.strokeStyle = color
  ctx.lineWidth = width
  if (dashed) ctx.setLineDash([4, 3])
  ctx.beginPath()
  let pen = false
  const count = Math.min(values.length, depths.length)
  for (let index = 0; index < count; index += 1) {
    const value = values[index]
    if (value === null || !Number.isFinite(value)) {
      pen = false
      continue
    }
    const x = xFor(Math.min(s1, Math.max(s0, value)))
    const y = yFor(depths[index])
    if (pen) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
    pen = true
  }
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = 1
}
