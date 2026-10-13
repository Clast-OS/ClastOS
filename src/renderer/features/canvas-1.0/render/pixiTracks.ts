import * as PIXI from 'pixi.js';

import {
  GRID_COLOR,
  HEADER_BG,
  HEADER_BORDER,
  HEADER_HEIGHT,
  SELECTION_BORDER,
  SHADING_ROW_HEIGHT,
  TITLE_DIVIDER,
  TRACK_TITLE_HEIGHT,
  headerTemplate,
  labelStyle,
  panelLabelStyle,
  uiLabelStyle,
  type CurvePoints,
  type PanelLayout,
  type RenderContext,
  type TrackLayout,
} from './pixiHostContext';
import {
  formatLiveValue,
  formatScaleValue,
  parseHexColor,
  projectDepthToY,
  projectValueToX,
  readableTextColor,
  resolveGridInterval,
} from './scales';
import {
  buildPolySegments,
  buildRefSegments,
  findNearestDepth,
  interpolateValueAtDepth,
  isInvalidSample,
  type Point,
} from './fillSegments';
import { gapThreshold } from '../../canvas-engine/curveTrackUtils';
import { logTickRatios, resolveScaleEdges } from '../../canvas-engine/scaleMath';
import { drawSelectionBands } from './pixiOverlays';
import type { Track, CurveOnTrack } from '../types';

/** Classic curve track: header bg, title divider, grid, headers, curves, fills. */
export function drawCurveTrack(ctx: RenderContext, layout: PanelLayout, tl: TrackLayout, track: Track, curvePoints: CurvePoints[]): void {
  const { top, plotHeight, pixelsPerUnit } = layout;
  const x = tl.x;
  const width = tl.width;
  const bottom = top + HEADER_HEIGHT + plotHeight;
  const curves = track.curves ?? [];
  const template = headerTemplate(track.headerTemplate);
  const isSelected = ctx.selectionTrackId === track.trackId;

  // Header background + selection border + title divider + panel label.
  const headerBg = new PIXI.Graphics();
  headerBg.beginFill(HEADER_BG);
  headerBg.lineStyle(1, isSelected ? SELECTION_BORDER : HEADER_BORDER, isSelected ? 0.55 : 0.9);
  headerBg.drawRect(x, top, width, HEADER_HEIGHT);
  headerBg.endFill();
  headerBg.lineStyle(1, TITLE_DIVIDER, 1);
  headerBg.moveTo(x, top + TRACK_TITLE_HEIGHT).lineTo(x + width, top + TRACK_TITLE_HEIGHT);
  ctx.root.addChild(headerBg);
  const label = new PIXI.Text((track.label ?? '').toUpperCase(), panelLabelStyle());
  label.x = x + 8;
  label.y = top + 5;
  ctx.root.addChild(label);

  // Grid (below curves unless configured above).
  const gridConfig = track.grid ?? { vertical: 'major', horizontal: true };
  drawGrid(ctx, layout, track, gridConfig, x, width, bottom, isSelected, false);
  drawSelectionBands(ctx, layout, x, width);

  // Shading header strips.
  const activeShadings = curves
    .filter((c) => c.fill && c.fill.mode !== 'none')
    .sort((a, b) => (a.fill?.order ?? Number.MAX_SAFE_INTEGER) - (b.fill?.order ?? Number.MAX_SAFE_INTEGER));
  let rowY = top + template.rowStart;
  for (const sc of activeShadings) {
    const fill = sc.fill!;
    const posColor = parseHexColor(fill.positiveColor ?? fill.color ?? sc.color);
    const negColor = parseHexColor(fill.negativeColor ?? fill.color ?? sc.color);
    const fillOpacity = Math.min(0.6, (fill.opacity ?? 0.2) + 0.2);
    const strip = new PIXI.Graphics();
    if (fill.mode === 'between' || fill.mode === 'reference') {
      strip.beginFill(posColor, fillOpacity).drawRect(x, rowY, width / 2, 20).endFill();
      strip.beginFill(negColor, fillOpacity).drawRect(x + width / 2, rowY, width / 2, 20).endFill();
    } else {
      strip.beginFill(posColor, fillOpacity).drawRect(x, rowY, width, 20).endFill();
    }
    ctx.root.addChild(strip);
    let labelStr = fill.displayName ?? sc.displayName ?? sc.curveName;
    if (!fill.displayName) {
      if (fill.mode === 'between' && fill.targetCurveId) {
        const target = curves.find((c) => c.instanceId === fill.targetCurveId);
        if (target) labelStr += `/${target.displayName ?? target.curveName}`;
      } else if (fill.mode === 'reference') {
        labelStr += '/Baseline';
      }
    }
    const lt = new PIXI.Text(labelStr, {
      fontFamily: 'Inter',
      fontSize: fill.labelFontSize ?? 10,
      fill: readableTextColor(posColor),
      fontWeight: (fill.labelFontWeight ?? '500') as PIXI.TextStyleFontWeight,
      fontStyle: (fill.labelFontStyle ?? 'normal') as PIXI.TextStyleFontStyle,
    });
    lt.x = x + (width - lt.width) / 2;
    lt.y = rowY + 4;
    ctx.root.addChild(lt);
    const border = new PIXI.Graphics();
    border.lineStyle(1, HEADER_BORDER, 1).moveTo(x, rowY + 20).lineTo(x + width, rowY + 20);
    ctx.root.addChild(border);
    rowY += SHADING_ROW_HEIGHT;
  }

  // Curve header rows.
  const cursorDepth = ctx.hoverDepth;
  for (const curve of curves) {
    const color = parseHexColor(curve.color);
    const rowTop = rowY;
    rowY += template.rowHeight;
    if (rowTop > top + HEADER_HEIGHT - 12) break;
    const accent = new PIXI.Graphics();
    accent.beginFill(color, 0.14).drawRoundedRect(x + 6, rowTop - 2, width - 12, template.rowHeight - 2, 4).endFill();
    ctx.root.addChild(accent);
    const scaleLine = new PIXI.Graphics();
    scaleLine.lineStyle(2, color, Math.max(0.75, curve.opacity));
    scaleLine.moveTo(x + 10, rowTop + Math.max(12, Math.floor(template.rowHeight / 2)));
    scaleLine.lineTo(x + width - 10, rowTop + Math.max(12, Math.floor(template.rowHeight / 2)));
    ctx.root.addChild(scaleLine);
    const nameText = new PIXI.Text(curve.displayName ?? curve.curveName, {
      fontFamily: 'Inter',
      fontSize: curve.labelFontSize ?? 11,
      fontWeight: (curve.labelFontWeight ?? '600') as PIXI.TextStyleFontWeight,
      fontStyle: (curve.labelFontStyle ?? 'normal') as PIXI.TextStyleFontStyle,
      fill: color,
    });
    nameText.x = x + (width - nameText.width) / 2;
    nameText.y = rowTop - 1;
    ctx.root.addChild(nameText);
    const monoStyle = labelStyle(9, color, '400');
    // Same edge rule as the Well Canvas engine: reversed curves show the
    // larger limit on the left so headers match the drawn polyline.
    const edges = resolveScaleEdges(curve.scaleMin, curve.scaleMax, curve.scaleReversed);
    const minText = new PIXI.Text(formatScaleValue(edges.left), monoStyle);
    minText.x = x + 10;
    minText.y = rowTop + template.rowHeight - 9;
    ctx.root.addChild(minText);
    const unitText = new PIXI.Text(curve.unit ?? '', labelStyle(9, color, '400'));
    unitText.x = x + (width - unitText.width) / 2;
    unitText.y = rowTop + template.rowHeight - 9;
    ctx.root.addChild(unitText);
    const maxText = new PIXI.Text(formatScaleValue(edges.right), labelStyle(9, color, '400'));
    maxText.x = x + width - maxText.width - 10;
    maxText.y = rowTop + template.rowHeight - 9;
    ctx.root.addChild(maxText);
    // Live value at the cursor depth (classic template behavior). Gated by the
    // same gap notion as the canvas-engine renderer: no nearby sample means
    // the curve is empty here, not equal to its nearest sample.
    const data = ctx.data.get(curve.curveId);
    const nearest = cursorDepth !== null && data ? findNearestDepth(data.depth, cursorDepth) : -1;
    const raw = nearest >= 0 && data && Math.abs((data.depth[nearest] ?? NaN) - (cursorDepth ?? NaN)) <= gapThreshold(data.depth) / 2
      ? data.value[nearest]
      : null;
    const liveValue = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
    if (liveValue !== null) {
      const liveText = new PIXI.Text(
        Number.isFinite(liveValue) ? formatLiveValue(liveValue) : '-',
        labelStyle(10, 0xe2e8f0, '400'),
      );
      liveText.x = x + width - liveText.width - 10;
      liveText.y = rowTop - 1;
      ctx.root.addChild(liveText);
    }
  }

  // Fills first (below curves), then polylines with retained point maps.
  drawFills(ctx, layout, track, x, width, curves, curvePoints);
  for (const curve of curves) {
    drawCurve(ctx, layout, track, curve, x, width, curvePoints);
  }
  void pixelsPerUnit;
}


/** Classic grid: vertical majors/minors/custom + log ticks + horizontal lines. */
export function drawGrid(
  ctx: RenderContext,
  layout: PanelLayout,
  track: Track,
  gridConfig: NonNullable<Track['grid']>,
  x: number,
  width: number,
  bottom: number,
  isSelected: boolean,
  zAbove: boolean,
): void {
  void zAbove;
  const top = layout.top + HEADER_HEIGHT;
  const grid = new PIXI.Graphics();
  if (gridConfig.vertical !== 'none') {
    const curves = track.curves ?? [];
    const scaleCurve =
      curves.find((c) => Number.isFinite(c.scaleMin) && Number.isFinite(c.scaleMax)) ?? curves[0];
    const isLog = curves.some((c) => c.scaleType === 'log');
    let positions: number[] = [];
    if (gridConfig.vertical === 'minor') {
      positions = isLog && scaleCurve ? logTickRatios(scaleCurve.scaleMin, scaleCurve.scaleMax, scaleCurve.scaleReversed, true) : [];
      if (positions.length === 0) positions = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    } else if (gridConfig.vertical === 'custom') {
      const divisions = Math.max(2, Math.min(12, gridConfig.verticalDivisions ?? 4));
      positions = Array.from({ length: divisions - 1 }, (_, idx) => (idx + 1) / divisions);
    } else {
      positions = isLog && scaleCurve ? logTickRatios(scaleCurve.scaleMin, scaleCurve.scaleMax, scaleCurve.scaleReversed, false) : [];
      if (positions.length === 0) positions = [0.25, 0.5, 0.75];
    }
    grid.lineStyle(1, GRID_COLOR, gridConfig.vertical === 'minor' ? 0.6 : 1);
    positions.forEach((position) => {
      const gridX = x + width * position;
      grid.moveTo(gridX, top).lineTo(gridX, bottom);
    });
  }
  if (gridConfig.horizontal) {
    const interval =
      gridConfig.horizontalInterval && Number.isFinite(gridConfig.horizontalInterval)
        ? gridConfig.horizontalInterval
        : resolveGridInterval(layout.pixelsPerUnit);
    let depth = Math.ceil(layout.depthFrom / interval) * interval;
    grid.lineStyle(1, GRID_COLOR, 0.65);
    while (depth <= layout.depthTo) {
      const y = layout.top + HEADER_HEIGHT + (depth - layout.depthFrom) * layout.pixelsPerUnit;
      if (y > top && y < bottom) grid.moveTo(x, y).lineTo(x + width, y);
      depth += interval;
    }
  }
  grid.lineStyle(1, TITLE_DIVIDER, 1);
  grid.moveTo(x + width, top).lineTo(x + width, bottom);
  if (isSelected) {
    grid.lineStyle(1, SELECTION_BORDER, 0.45);
    grid.drawRect(x, top, width, bottom - top);
  }
  ctx.root.addChild(grid);
}


export function logTicks(scaleMin: number, scaleMax: number, minor: boolean): number[] {
  // Kept for backwards compatibility; new code should use logTickRatios
  // from scaleMath (order-insensitive limits + explicit reversal flag).
  const ticks = logTickRatios(scaleMin, scaleMax, false, minor);
  return ticks.length > 0 ? ticks : minor ? [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9] : [0.25, 0.5, 0.75];
}


/** All fill modes with crossover splitting, ported from the classic engine. */
export function drawFills(ctx: RenderContext, layout: PanelLayout, track: Track, x: number, width: number, curves: CurveOnTrack[], curvePoints: CurvePoints[]): void {
  const { top, plotHeight, depthFrom, depthTo, pixelsPerUnit } = layout;
  const toY = (depth: number) => top + HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
  for (const curve of curves) {
    const fill = curve.fill;
    if (!fill || fill.mode === 'none' || curve.visible === false) continue;
    const points = curvePoints.find((cp) => cp.instanceId === curve.instanceId && cp.trackId === track.trackId)?.points;
    if (!points || points.length < 2) continue;
    const posColor = parseHexColor(fill.positiveColor ?? fill.color ?? curve.color);
    const negColor = parseHexColor(fill.negativeColor ?? fill.color ?? curve.color);
    const fillOpacity = fill.opacity ?? 0.15;
    const g = new PIXI.Graphics();
    if (fill.mode === 'between') {
      const target = curves.find((c) => c.instanceId === fill.targetCurveId);
      const targetData = target ? ctx.data.get(target.curveId) : null;
      const primaryData = ctx.data.get(curve.curveId);
      if (target && targetData && primaryData) {
        const samples: Array<{ xP: number; xT: number; y: number }> = [];
        const n = Math.min(primaryData.depth.length, primaryData.value.length);
        for (let i = 0; i < n; i += 1) {
          const depth = primaryData.depth[i] ?? 0;
          const value = primaryData.value[i];
          if (value === null || value === undefined || isInvalidSample(value)) continue;
          if (depth < depthFrom || depth > depthTo) continue;
          const targetValue = interpolateValueAtDepth(targetData.depth, targetData.value, depth);
          if (targetValue === null) continue;
          const y = toY(depth);
          if (y < top + HEADER_HEIGHT || y > top + HEADER_HEIGHT + plotHeight) continue;
          samples.push({
            xP: x + projectValueToX(value, curve.scaleMin, curve.scaleMax, width, curve.scaleType, curve.scaleReversed),
            xT: x + projectValueToX(targetValue, target.scaleMin, target.scaleMax, width, target.scaleType, target.scaleReversed),
            y,
          });
        }
        for (const seg of buildPolySegments(samples)) {
          g.beginFill(seg.positive ? posColor : negColor, fillOpacity);
          g.moveTo(seg.pts[0]?.x ?? 0, seg.pts[0]?.y ?? 0);
          for (let i = 1; i < seg.pts.length; i += 1) g.lineTo(seg.pts[i]?.x ?? 0, seg.pts[i]?.y ?? 0);
          const bSide = seg.bSide ?? [];
          for (let i = bSide.length - 1; i >= 0; i -= 1) g.lineTo(bSide[i]?.x ?? 0, bSide[i]?.y ?? 0);
          g.endFill();
        }
      }
    } else if (fill.mode === 'left' || fill.mode === 'right') {
      const boundaryX = fill.mode === 'right' ? x + width : x;
      g.beginFill(posColor, fillOpacity);
      g.moveTo(boundaryX, points[0]?.y ?? 0);
      for (const pt of points) g.lineTo(pt.x, pt.y);
      g.lineTo(boundaryX, points[points.length - 1]?.y ?? 0);
      g.endFill();
    } else if (fill.mode === 'reference') {
      const boundaryX =
        x + projectValueToX(fill.referenceValue ?? 0, curve.scaleMin, curve.scaleMax, width, curve.scaleType, curve.scaleReversed);
      for (const seg of buildRefSegments(points, boundaryX)) {
        g.beginFill(seg.positive ? posColor : negColor, fillOpacity);
        g.moveTo(boundaryX, seg.pts[0]?.y ?? 0);
        for (const pt of seg.pts) g.lineTo(pt.x, pt.y);
        g.lineTo(boundaryX, seg.pts[seg.pts.length - 1]?.y ?? 0);
        g.endFill();
      }
      // 2px baseline through the plot area (classic reference mode).
      g.lineStyle(2, posColor, 0.6).moveTo(boundaryX, top + HEADER_HEIGHT).lineTo(boundaryX, top + HEADER_HEIGHT + plotHeight);
    }
    ctx.root.addChild(g);
  }
}


/** Polyline rendering with null/-9999 breaks, viewport clipping, selection width bump. */
export function drawCurve(ctx: RenderContext, layout: PanelLayout, track: Track, curve: CurveOnTrack, x: number, width: number, curvePoints: CurvePoints[]): void {
  const series = ctx.data.get(curve.curveId);
  if (!series || series.depth.length === 0 || curve.visible === false) return;
  const { top, plotHeight, depthFrom, depthTo, pixelsPerUnit } = layout;
  const color = parseHexColor(curve.color);
  const points: Point[] = [];
  const g = new PIXI.Graphics();
  const isCurveSelected = ctx.selectionCurveInstanceId === curve.instanceId;
  g.lineStyle({
    width: isCurveSelected ? curve.lineWidth + 1 : curve.lineWidth,
    color,
    alpha: curve.opacity,
    join: PIXI.LINE_JOIN.ROUND,
    cap: PIXI.LINE_CAP.ROUND,
  });
  let penDown = false;
  let previousDepth: number | null = null;
  // Absent rows (computed curves skip depths where inputs were invalid) must
  // break the line just like null values do.
  const maxStep = gapThreshold(series.depth);
  const n = Math.min(series.depth.length, series.value.length);
  for (let i = 0; i < n; i += 1) {
    const v = series.value[i];
    const depth = series.depth[i];
    if (v === null || v === undefined || depth === undefined || isInvalidSample(v)) {
      penDown = false;
      previousDepth = null;
      continue;
    }
    if (depth < depthFrom || depth > depthTo) {
      penDown = false;
      previousDepth = null;
      continue;
    }
    const y = top + HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
    if (y < top + HEADER_HEIGHT || y > top + HEADER_HEIGHT + plotHeight) {
      penDown = false;
      previousDepth = null;
      continue;
    }
    if (previousDepth !== null && depth - previousDepth > maxStep) penDown = false;
    const px = x + projectValueToX(v, curve.scaleMin, curve.scaleMax, width, curve.scaleType, curve.scaleReversed);
    points.push({ x: px, y });
    previousDepth = depth;
    if (!penDown) {
      g.moveTo(px, y);
      penDown = true;
    } else {
      g.lineTo(px, y);
    }
  }
  ctx.root.addChild(g);
  curvePoints.push({ instanceId: curve.instanceId, trackId: track.trackId, wellId: curve.wellId, panelIndex: layout.panelIndex, points });
}


/** Zone blocks tinted like the DOM overlay: color @ 40% + white border. */
export function drawZoneTrack(ctx: RenderContext, layout: PanelLayout, tl: TrackLayout, track: Track): void {
  const { top, plotHeight, depthFrom, depthTo } = layout;
  const x = tl.x;
  const width = tl.width;
  const bg = new PIXI.Graphics();
  bg.beginFill(0x111827, 1);
  bg.drawRect(x, top, width, HEADER_HEIGHT + plotHeight);
  bg.endFill();
  ctx.root.addChild(bg);
  const label = new PIXI.Text((track.label ?? 'Zones').toUpperCase(), panelLabelStyle());
  label.x = x + 8;
  label.y = top + 5;
  ctx.root.addChild(label);
  const slots = ctx.zones.get(track.trackId) ?? [];
  const toY = (d: number) => top + HEADER_HEIGHT + projectDepthToY(d, depthFrom, depthTo, plotHeight);
  for (const slot of slots) {
    const topY = toY(Math.min(slot.top, slot.base));
    const botY = toY(Math.max(slot.top, slot.base));
    const clampedTop = Math.max(topY, top + HEADER_HEIGHT);
    const clampedBot = Math.min(botY, top + HEADER_HEIGHT + plotHeight);
    if (clampedBot - clampedTop < 2) continue;
    const block = new PIXI.Graphics();
    block.beginFill(parseHexColor(slot.color ?? '#E74C3C'), 0.4);
    block.drawRoundedRect(x + 4, clampedTop, width - 8, clampedBot - clampedTop, 6);
    block.endFill();
    block.lineStyle(1, 0xffffff, 0.2).drawRoundedRect(x + 4, clampedTop, width - 8, clampedBot - clampedTop, 6);
    ctx.root.addChild(block);
    if (clampedBot - clampedTop > 16 && slot.name) {
      const name = new PIXI.Text(slot.name, uiLabelStyle(10, 0xffffff, '500'));
      name.x = x + 8;
      name.y = clampedTop + 3;
      ctx.root.addChild(name);
    }
  }
}


