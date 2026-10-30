import { useEffect, useRef } from 'react'

import { SONIC_COLORS, type DepthPicks } from '../sonicDisplay'

interface WiggleCanvasProps {
  traces: Float32Array | null
  shape: [number, number, number] | null
  dtUs: number
  spM: number[] | null
  picks: DepthPicks | null
  depthLabel: string
}

const FT_PER_M = 3.28084

/**
 * Reference-style receiver gather for one depth.
 *
 * All receivers are drawn as wiggle lanes over a common time axis. Receiver 1
 * sits at the bottom because the receiver array is uphole of the transmitter:
 * deeper receiver numbers are shallower in earth space. P/S pick moveout lines
 * are dashed cyan/yellow, matching the standalone page.
 */
export default function WiggleCanvas({
  traces,
  shape,
  dtUs,
  spM,
  picks,
  depthLabel,
}: WiggleCanvasProps) {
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

      if (!traces || !shape) {
        placeholder(ctx, height)
        return
      }

      const [, nReceivers, nSamples] = shape
      if (nReceivers <= 0 || nSamples <= 0) {
        placeholder(ctx, height)
        return
      }
      const rowOffset = Math.floor(shape[0] / 2) * nReceivers * nSamples
      const maxTime = Math.max(1, nSamples * dtUs)
      const padLeft = 30
      const padBottom = 18
      const padTop = 8
      const plotW = Math.max(1, width - padLeft - 10)
      const plotH = Math.max(1, height - padTop - padBottom)
      const laneH = plotH / nReceivers
      let amplitude = 1e-9
      for (let rx = 0; rx < nReceivers; rx += 1) {
        const base = rowOffset + rx * nSamples
        for (let sample = 0; sample < nSamples; sample += 2) {
          amplitude = Math.max(amplitude, Math.abs(traces[base + sample]))
        }
      }

      ctx.strokeStyle = SONIC_COLORS.grid
      ctx.fillStyle = SONIC_COLORS.text
      ctx.font = '9px ui-sans-serif, system-ui, sans-serif'
      ctx.lineWidth = 1
      const tickStep = maxTime > 4000 ? 1000 : 500
      for (let time = 0; time <= maxTime; time += tickStep) {
        const x = padLeft + (time / maxTime) * plotW
        ctx.beginPath()
        ctx.moveTo(x, padTop)
        ctx.lineTo(x, padTop + plotH)
        ctx.stroke()
        ctx.fillText(`${(time / 1000).toFixed(time === 0 ? 0 : 1)}ms`, x - 8, height - 4)
      }

      const yFor = (rx: number) => padTop + (nReceivers - 1 - rx + 0.5) * laneH
      for (let rx = 0; rx < nReceivers; rx += 1) {
        const base = rowOffset + rx * nSamples
        const y0 = yFor(rx)
        ctx.strokeStyle = 'rgba(159,180,204,0.92)'
        ctx.beginPath()
        for (let sample = 0; sample < nSamples; sample += 1) {
          const x = padLeft + (sample * dtUs / maxTime) * plotW
          const y = y0 - (traces[base + sample] / amplitude) * laneH * 0.42
          if (sample === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        ctx.fillStyle = SONIC_COLORS.text
        ctx.fillText(`R${rx + 1}`, 2, y0 + 3)
      }

      if (spM && spM.length >= nReceivers) {
        const z = spM.map((offset) => Math.abs(offset) * FT_PER_M)
        const z0 = z[0]
        const moveout = (pick: { s: number; tau: number | null } | null | undefined, color: string) => {
          if (!pick || pick.tau === null) return
          ctx.strokeStyle = color
          ctx.lineWidth = 1.4
          ctx.setLineDash([6, 4])
          ctx.beginPath()
          for (let rx = 0; rx < nReceivers; rx += 1) {
            const time = pick.tau + pick.s * (z[rx] - z0)
            const x = padLeft + (time / maxTime) * plotW
            const y = yFor(rx)
            if (rx === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
          ctx.setLineDash([])
          ctx.lineWidth = 1
        }
        moveout(picks?.P, SONIC_COLORS.p)
        moveout(picks?.S, SONIC_COLORS.s)
      }

      ctx.fillStyle = 'rgba(148,163,184,0.85)'
      ctx.font = '10px ui-sans-serif, system-ui, sans-serif'
      ctx.fillText(depthLabel, padLeft + 4, padTop + 12)
    }

    draw()
    window.addEventListener('resize', draw)
    return () => window.removeEventListener('resize', draw)
  }, [depthLabel, dtUs, picks, shape, spM, traces])

  return <canvas ref={canvasRef} className="block h-full w-full cursor-crosshair" />
}

function placeholder(ctx: CanvasRenderingContext2D, height: number) {
  ctx.fillStyle = 'rgba(148,163,184,0.75)'
  ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
  ctx.fillText('Pick a source to see the receiver gather', 16, height / 2)
}
