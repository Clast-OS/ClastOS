import { useEffect, useRef } from 'react'

interface WiggleCanvasProps {
  traces: Float32Array | null
  shape: [number, number, number] | null
  receiver: number
  view: 'section' | 'gather'
  depthLabel: string
  timeLabel: string
}

/**
 * Sonic waveform display.
 *
 * `section` stacks one receiver's trace per depth (depth on Y, time on X) as a
 * variable-density image with a wiggle overlay. `gather` draws all receivers of
 * one depth, offset vertically, so the moveout is visible.
 */
export default function WiggleCanvas({
  traces,
  shape,
  receiver,
  view,
  depthLabel,
  timeLabel,
}: WiggleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    if (!parent) return
    const dpr = window.devicePixelRatio || 1
    const width = parent.clientWidth
    const height = parent.clientHeight
    canvas.width = Math.max(1, Math.floor(width * dpr))
    canvas.height = Math.max(1, Math.floor(height * dpr))
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = '#0b1020'
    ctx.fillRect(0, 0, width, height)

    const padLeft = 56
    const padBottom = 22
    const padTop = 10
    const plotW = Math.max(1, width - padLeft - 12)
    const plotH = Math.max(1, height - padTop - padBottom)

    if (!traces || !shape) {
      drawPlaceholder(ctx, height)
      return
    }

    const [nDepth, nReceivers, nSamples] = shape
    const data = traces

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i <= 4; i += 1) {
      const x = padLeft + (plotW * i) / 4
      ctx.moveTo(x, padTop)
      ctx.lineTo(x, padTop + plotH)
    }
    ctx.stroke()

    if (view === 'section') {
      const rowH = plotH / Math.max(1, nDepth)
      const amp = rowH * 0.42
      const rx = Math.max(0, Math.min(nReceivers - 1, receiver))

      const image = ctx.createImageData(Math.max(1, Math.floor(plotW)), Math.max(1, Math.floor(plotH)))
      const imgW = image.width
      const imgH = image.height
      for (let y = 0; y < imgH; y += 1) {
        const row = Math.min(nDepth - 1, Math.floor((y / imgH) * nDepth))
        for (let x = 0; x < imgW; x += 1) {
          const sample = Math.min(nSamples - 1, Math.floor((x / imgW) * nSamples))
          const value = data[(row * nReceivers + rx) * nSamples + sample]
          const intensity = Math.max(0, Math.min(1, (value + 1) / 2))
          const offset = (y * imgW + x) * 4
          // Deep blue -> white: variable-density convention where positive
          // amplitude is dark and negative is light.
          const shade = Math.round(255 * (1 - intensity))
          image.data[offset] = shade
          image.data[offset + 1] = shade
          image.data[offset + 2] = Math.min(255, shade + 18)
          image.data[offset + 3] = 235
        }
      }
      ctx.putImageData(image, padLeft, padTop)

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)'
      ctx.lineWidth = 1
      for (let row = 0; row < nDepth; row += 1) {
        const baseY = padTop + rowH * row + rowH / 2
        ctx.beginPath()
        for (let sample = 0; sample < nSamples; sample += 1) {
          const x = padLeft + (plotW * sample) / Math.max(1, nSamples - 1)
          const value = data[(row * nReceivers + rx) * nSamples + sample]
          const y = baseY - value * amp
          if (sample === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    } else {
      const row = Math.max(0, Math.min(nDepth - 1, Math.floor(nDepth / 2)))
      const laneH = plotH / Math.max(1, nReceivers)
      const amp = laneH * 0.42
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)'
      ctx.lineWidth = 1
      for (let rx = 0; rx < nReceivers; rx += 1) {
        const baseY = padTop + laneH * rx + laneH / 2
        ctx.beginPath()
        for (let sample = 0; sample < nSamples; sample += 1) {
          const x = padLeft + (plotW * sample) / Math.max(1, nSamples - 1)
          const value = data[(row * nReceivers + rx) * nSamples + sample]
          const y = baseY - value * amp
          if (sample === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    }

    ctx.fillStyle = 'rgba(148, 163, 184, 0.9)'
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    ctx.fillText(depthLabel, 6, padTop + 12)
    ctx.fillText(timeLabel, padLeft, height - 6)
  }, [traces, shape, receiver, view, depthLabel, timeLabel])

  return <canvas ref={canvasRef} className="block h-full w-full" />
}

function drawPlaceholder(ctx: CanvasRenderingContext2D, height: number) {
  ctx.fillStyle = 'rgba(148, 163, 184, 0.75)'
  ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
  ctx.fillText('Load a DLIS to see waveforms', 16, height / 2)
}
