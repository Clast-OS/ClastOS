import type { CrossplotUserNodeEndpointLine } from '../crossplot/types'
import type { CrossplotEngine } from './CrossplotEngine'
import { pixelToX, pixelToY, xToPixel, yToPixel } from './crossplotCoordTransform'

type P = { x: number; y: number }

export function renderUserNodeEndpointOverlay(e: CrossplotEngine): void {
  e.userNodeEndpointGraphics.clear()
  if (!e.config || !e.viewport || !e.config.userNodeEndpointLines?.length) return
  e.config.userNodeEndpointLines.forEach((line) => {
    const color = colorNumber(line.color)
    const points = line.points.map((point) => ({
      ...point,
      px: xToPixel(point.x, e.viewport!, e.config!.xLog, e.config!.xReversed ?? false, e.plotBounds),
      py: yToPixel(point.y, e.viewport!, e.config!.yLog, e.config!.yReversed ?? false, e.plotBounds),
    }))
    if (points.length > 1) {
      drawEndpointPolyline(e, points, 7, 0x020617, 0.78)
      drawEndpointPolyline(e, points, 3, color, 0.98)
    }
    points.forEach((point) => {
      e.userNodeEndpointGraphics.lineStyle(2, color, 0.28)
      e.userNodeEndpointGraphics.beginFill(color, 0.10)
      e.userNodeEndpointGraphics.drawCircle(point.px, point.py, 18)
      e.userNodeEndpointGraphics.endFill()
      e.userNodeEndpointGraphics.lineStyle(2, 0x020617, 0.95)
      e.userNodeEndpointGraphics.beginFill(color, 0.98)
      e.userNodeEndpointGraphics.drawCircle(point.px, point.py, 8)
      e.userNodeEndpointGraphics.endFill()
    })
  })
}

function drawEndpointPolyline(
  e: CrossplotEngine,
  points: Array<{ px: number; py: number }>,
  width: number,
  color: number,
  alpha: number,
) {
  e.userNodeEndpointGraphics.lineStyle(width, color, alpha)
  endpointSegments(points).forEach(([start, end]) => {
    e.userNodeEndpointGraphics.moveTo(start.px, start.py)
    e.userNodeEndpointGraphics.lineTo(end.px, end.py)
  })
}

export function endpointSegments<T extends { px: number; py: number }>(points: T[]) {
  if (points.length < 2) return []
  return points.map((point, index) => [point, points[(index + 1) % points.length]] as const)
}

export function hitUserNodeEndpoint(e: CrossplotEngine, p: P) {
  if (!e.config || !e.viewport || !e.config.userNodeEndpointLines?.length) return null
  for (const line of e.config.userNodeEndpointLines) {
    for (const point of line.points) {
      const px = xToPixel(point.x, e.viewport, e.config.xLog, e.config.xReversed ?? false, e.plotBounds)
      const py = yToPixel(point.y, e.viewport, e.config.yLog, e.config.yReversed ?? false, e.plotBounds)
      if (Math.hypot(p.x - px, p.y - py) <= 18) return { lineId: line.id, pointId: point.id }
    }
  }
  return null
}

export function moveUserNodeEndpoint(e: CrossplotEngine, p: P): CrossplotUserNodeEndpointLine[] {
  if (!e.config || !e.viewport || !e.endpointDrag) return e.config?.userNodeEndpointLines ?? []
  const xPixel = clamp(p.x, e.plotBounds.x, e.plotBounds.x + e.plotBounds.width)
  const yPixel = clamp(p.y, e.plotBounds.y, e.plotBounds.y + e.plotBounds.height)
  const x = round(pixelToX(xPixel, e.viewport, e.config.xLog, e.config.xReversed ?? false, e.plotBounds))
  const y = round(pixelToY(yPixel, e.viewport, e.config.yLog, e.config.yReversed ?? false, e.plotBounds))
  const lines = (e.config.userNodeEndpointLines ?? []).map((line) => line.id === e.endpointDrag?.lineId
    ? { ...line, points: line.points.map((point) => point.id === e.endpointDrag?.pointId ? { ...point, x, y } : point) }
    : line)
  e.config = { ...e.config, userNodeEndpointLines: lines }
  renderUserNodeEndpointOverlay(e)
  e.app.render()
  return lines
}

function colorNumber(value: string) {
  return Number.parseInt(value.replace('#', ''), 16) || 0x06B6D4
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function round(value: number) {
  return Number(value.toFixed(6))
}
