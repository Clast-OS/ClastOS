import { useEffect, useRef } from 'react'

interface HeatmapCanvasProps {
  values: Float32Array | Uint8Array | null
  rows: number
  columns: number
  xValues: number[] | null
  yValues: number[] | null
  xLabel: string
  yLabel: string
  variant: 'coherence' | 'projection'
  yInverted?: boolean
}

/**
 * Depth/slowness and slowness/time image panel.
 *
 * Values arrive normalised: coherence in 0..1, projections as 0..255 with a
 * separate valid mask already folded to zero. Drawing is nearest-neighbour at
 * canvas resolution, which keeps thin streaks intact.
 */
export default function HeatmapCanvas({
  values,
  rows,
  columns,
  xValues,
  yValues,
  xLabel,
  yLabel,
  variant,
  yInverted = false,
}: HeatmapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) return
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

    const padLeft = 52
    const padBottom = 26
    const padTop = 10
    const padRight = 10
    const plotW = Math.max(1, width - padLeft - padRight)
    const plotH = Math.max(1, height - padTop - padBottom)

    if (!values || rows <= 0 || columns <= 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.75)'
      ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
      ctx.fillText('No map yet', 16, height / 2)
      return
    }

    const image = ctx.createImageData(Math.max(1, Math.floor(plotW)), Math.max(1, Math.floor(plotH)))
    const imgW = image.width
    const imgH = image.height
    for (let y = 0; y < imgH; y += 1) {
      const sourceRow = Math.min(rows - 1, Math.floor((y / imgH) * rows))
      const row = yInverted ? rows - 1 - sourceRow : sourceRow
      for (let x = 0; x < imgW; x += 1) {
        const column = Math.min(columns - 1, Math.floor((x / imgW) * columns))
        const raw = values[row * columns + column]
        const t = variant === 'coherence' ? Math.max(0, Math.min(1, raw)) : Math.max(0, Math.min(1, raw / 255))
        const [r, g, b] = variant === 'coherence' ? coherenceRamp(t) : depthRamp(t)
        const offset = (y * imgW + x) * 4
        image.data[offset] = r
        image.data[offset + 1] = g
        image.data[offset + 2] = b
        image.data[offset + 3] = 255
      }
    }
    ctx.putImageData(image, padLeft, padTop)

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'
    ctx.lineWidth = 1
    ctx.strokeRect(padLeft, padTop, plotW, plotH)

    ctx.fillStyle = 'rgba(148, 163, 184, 0.9)'
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif'
    for (let i = 0; i <= 4; i += 1) {
      const fraction = i / 4
      const x = padLeft + plotW * fraction
      ctx.fillText(formatTick(pick(xValues, fraction)), x - 10, height - 8)
      const yFraction = yInverted ? 1 - fraction : fraction
      const y = padTop + plotH * fraction
      ctx.fillText(formatTick(pick(yValues, yFraction)), 4, y + 3)
    }
    ctx.fillText(xLabel, padLeft + plotW / 2 - xLabel.length * 3, height - 8)
    ctx.save()
    ctx.translate(12, padTop + plotH / 2)
    ctx.rotate(-Math.PI / 2)
    ctx.fillText(yLabel, -yLabel.length * 3, 0)
    ctx.restore()
  }, [values, rows, columns, xValues, yValues, xLabel, yLabel, variant, yInverted])

  return <canvas ref={canvasRef} className="block h-full w-full" />
}

function pick(values: number[] | null, fraction: number): number | null {
  if (!values || values.length === 0) return null
  const index = Math.max(0, Math.min(values.length - 1, Math.round(fraction * (values.length - 1))))
  return values[index]
}

function formatTick(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ''
  if (Math.abs(value) >= 1000) return value.toFixed(0)
  if (Math.abs(value) >= 100) return value.toFixed(0)
  if (Math.abs(value) >= 10) return value.toFixed(0)
  return value.toFixed(1)
}

function coherenceRamp(t: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [11, 16, 32]],
    [0.35, [30, 58, 138]],
    [0.6, [13, 148, 136]],
    [0.8, [250, 204, 21]],
    [1, [255, 255, 255]],
  ]
  return interpolate(stops, t)
}

function depthRamp(t: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [8, 11, 24]],
    [0.3, [30, 64, 175]],
    [0.6, [14, 165, 233]],
    [0.82, [250, 204, 21]],
    [1, [255, 255, 255]],
  ]
  return interpolate(stops, t)
}

function interpolate(
  stops: [number, [number, number, number]][],
  t: number,
): [number, number, number] {
  for (let i = 1; i < stops.length; i += 1) {
    const [right, rightColor] = stops[i]
    const [left, leftColor] = stops[i - 1]
    if (t <= right) {
      const span = Math.max(1e-6, right - left)
      const k = Math.max(0, Math.min(1, (t - left) / span))
      return [
        Math.round(leftColor[0] + (rightColor[0] - leftColor[0]) * k),
        Math.round(leftColor[1] + (rightColor[1] - leftColor[1]) * k),
        Math.round(leftColor[2] + (rightColor[2] - leftColor[2]) * k),
      ]
    }
  }
  return stops[stops.length - 1][1]
}
