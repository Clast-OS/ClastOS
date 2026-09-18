import * as PIXI from 'pixi.js';

import {
  CROSSHAIR_COLOR,
  DEFAULT_WELL_SEPARATOR_GAP,
  DEPTH_TRACK_WIDTH,
  HEADER_HEIGHT,
  SELECTION_BORDER,
  ZONE_CROSSHAIR_COLOR,
  labelStyle,
  type PanelLayout,
  type RenderContext,
} from './pixiHostContext';
import { parseHexColor } from './scales';

/** Selected-depth bands in the shared selection color (classic @0.15). */
export function drawSelectionBands(ctx: RenderContext, layout: PanelLayout, x: number, width: number): void {
  if (ctx.selection.depths.length === 0) return;
  const { top, plotHeight, depthFrom, depthTo, pixelsPerUnit } = layout;
  const g = new PIXI.Graphics();
  g.beginFill(parseHexColor(ctx.selectionColor), 0.15);
  for (const key of ctx.selection.depths) {
    const sep = key.lastIndexOf('|');
    if (sep < 0) continue;
    const depth = Number(key.slice(sep + 1));
    if (!Number.isFinite(depth) || depth < depthFrom || depth > depthTo) continue;
    const y = top + HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
    const bandHeight = Math.max(1 * pixelsPerUnit, 2);
    if (y - bandHeight / 2 < top + HEADER_HEIGHT || y + bandHeight / 2 > top + HEADER_HEIGHT + plotHeight) continue;
    g.drawRect(x, y - bandHeight / 2, width, bandHeight);
  }
  g.endFill();
  ctx.root.addChild(g);
}


/** Formation tops: confidence-colored lines + name/depth labels. */
export function drawTops(ctx: RenderContext, layout: PanelLayout): void {
  if (ctx.tops.length === 0) return;
  const { top, depthFrom, depthTo, pixelsPerUnit } = layout;
  const colors = { high: 0x22c55e, medium: 0xf59e0b, low: 0xef4444 };
  const totalWidth = layout.tracks.reduce((max, t) => Math.max(max, t.x + t.width), DEPTH_TRACK_WIDTH);
  for (const t of ctx.tops) {
    if (t.depth < depthFrom || t.depth > depthTo) continue;
    const y = top + HEADER_HEIGHT + (t.depth - depthFrom) * pixelsPerUnit;
    const g = new PIXI.Graphics();
    g.lineStyle(1, colors[t.confidence] ?? colors.medium, 0.8);
    g.moveTo(DEPTH_TRACK_WIDTH, y);
    g.lineTo(totalWidth, y);
    ctx.root.addChild(g);
    const nameText = new PIXI.Text(t.name, labelStyle(10, 0xffffff, '500'));
    nameText.x = DEPTH_TRACK_WIDTH + 8;
    nameText.y = y - 6;
    ctx.root.addChild(nameText);
    const depthText = new PIXI.Text(`${t.depth.toFixed(1)}m`, labelStyle(9, 0x94a3b8, '400'));
    depthText.x = DEPTH_TRACK_WIDTH + 8 + nameText.width + 8;
    depthText.y = y - 5;
    ctx.root.addChild(depthText);
  }
}


/** Horizontal crosshair line across the plot area (green during zone creation). */
export function drawCrosshair(ctx: RenderContext, layout: PanelLayout): void {
  if (!ctx.crosshairEnabled || ctx.hoverDepth === null) return;
  const { top, depthFrom, depthTo, pixelsPerUnit } = layout;
  const d = ctx.hoverDepth;
  if (d === null || !Number.isFinite(d) || d < depthFrom || d > depthTo) return;
  const y = top + HEADER_HEIGHT + (d - depthFrom) * pixelsPerUnit;
  const g = new PIXI.Graphics();
  g.lineStyle(1, ctx.zoneCreationActive ? ZONE_CROSSHAIR_COLOR : CROSSHAIR_COLOR, 0.5);
  g.moveTo(0, y);
  g.lineTo(ctx.containerWidth ?? DEPTH_TRACK_WIDTH, y);
  ctx.root.addChild(g);
}


/** Vertical blue separator centred in each inter-well gap (multi-well only). */
export function drawWellSeparators(ctx: RenderContext, layout: PanelLayout, canvasHeight: number): void {
  if (layout.wells.length <= 1) return;
  const gap = ctx.doc?.wellSeparatorWidth ?? DEFAULT_WELL_SEPARATOR_GAP;
  const g = new PIXI.Graphics();
  g.lineStyle(2, SELECTION_BORDER, 0.45);
  for (let i = 1; i < layout.wells.length; i += 1) {
    const well = layout.wells[i];
    if (!well) continue;
    const sx = well.depthTrackX - gap / 2;
    g.moveTo(sx, 0);
    g.lineTo(sx, canvasHeight);
  }
  ctx.root.addChild(g);
}

