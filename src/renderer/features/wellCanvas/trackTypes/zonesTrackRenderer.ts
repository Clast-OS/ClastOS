import * as PIXI from 'pixi.js'
import type { ZonesTrack } from './zonesTrackModel'
import type { ZoneSlot } from '../types/zoneTypes'
import { resolveSlotColor, hexToPIXI, resolveSubzoneColor } from './zonesSlotColors'

function drawSlotRect(
  g: PIXI.Graphics,
  color: number,
  alpha: number,
  x: number, y1: number, w: number, h: number,
): void {
  if (h <= 0) return
  g.beginFill(color, alpha)
  g.lineStyle(1, color, 0.6)
  g.drawRect(x, y1, w, h)
  g.endFill()
}

function addLabel(
  labels: PIXI.Container,
  text: string,
  x: number, y: number, w: number, h: number,
): void {
  if (h < 10) return
  const t = new PIXI.Text(text, { fontSize: 10, fill: 0xffffff, wordWrap: true, wordWrapWidth: w - 4 })
  t.x = x + 2
  t.y = y + h / 2 - t.height / 2
  labels.addChild(t)
}

export function renderZonesTrack(
  g: PIXI.Graphics,
  labels: PIXI.Container,
  track: ZonesTrack,
  depthFrom: number,
  _depthTo: number,
  pixelsPerUnit: number,
  _trackHeight: number,
): void {
  g.clear()
  while (labels.children.length) labels.removeChildAt(0)

  const topLevel = track.slots.filter((s) => s.parent_slot_id === null)
  const w = track.width

  topLevel.forEach((slot, idx) => {
    const y1 = (slot.top_md - depthFrom) * pixelsPerUnit
    const y2 = (slot.base_md - depthFrom) * pixelsPerUnit
    const h = y2 - y1
    const color = hexToPIXI(resolveSlotColor(slot, idx))
    const isHover = track.hoverSlotId === slot.id
    const alpha = slot.zone_name ? (isHover ? 0.55 : 0.38) : 0.06
    drawSlotRect(g, color, alpha, 0, y1, w, h)
    if (track.showLabels && slot.zone_name) addLabel(labels, slot.zone_name, 0, y1, w, h)
    if (track.showSubzones) renderChildren(g, labels, track, slot, depthFrom, pixelsPerUnit, w, idx)
  })
}

function renderChildren(
  g: PIXI.Graphics,
  labels: PIXI.Container,
  track: ZonesTrack,
  parent: ZoneSlot,
  depthFrom: number,
  pixelsPerUnit: number,
  w: number,
  parentIdx: number,
): void {
  const parentColor = resolveSlotColor(parent, parentIdx)
  const children = track.slots.filter((s) => s.parent_slot_id === parent.id)
  children.forEach((child, ci) => {
    const y1 = (child.top_md - depthFrom) * pixelsPerUnit
    const y2 = (child.base_md - depthFrom) * pixelsPerUnit
    const h = y2 - y1
    const color = hexToPIXI(resolveSubzoneColor(parentColor, ci))
    drawSlotRect(g, color, 0.60, 4, y1, w - 8, h)
    if (track.showLabels && child.zone_name) addLabel(labels, child.zone_name, 4, y1, w - 8, h)
  })
}
