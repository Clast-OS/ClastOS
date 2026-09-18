import * as PIXI from 'pixi.js';

import { chooseDepthInterval } from './scales';
import {
  DEPTH_BODY_BG,
  DEPTH_HEADER_BG,
  DEPTH_SCALE_BG,
  DEPTH_TITLE_BG,
  DEPTH_TRACK_WIDTH,
  HEADER_BORDER,
  HEADER_HEIGHT,
  MAJOR_TICK,
  MINIMAP_BG,
  MINIMAP_VIEW,
  MINIMAP_WIDTH,
  MINOR_TICK,
  TITLE_DIVIDER,
  labelStyle,
  uiLabelStyle,
  type PanelLayout,
  type RenderContext,
} from './pixiHostContext';

export function drawDepthTracks(ctx: RenderContext, layout: PanelLayout, canvasHeight: number): void {
  const { depthFrom, depthTo, pixelsPerUnit } = layout;
  const span = depthTo - depthFrom;
  for (const well of layout.wells) {
    const x = well.depthTrackX;
    const g = new PIXI.Graphics();

    g.beginFill(DEPTH_BODY_BG, 0.95);
    g.drawRect(x, layout.top + HEADER_HEIGHT, DEPTH_TRACK_WIDTH - MINIMAP_WIDTH, canvasHeight - layout.top - HEADER_HEIGHT);
    g.endFill();
    g.lineStyle(1, HEADER_BORDER, 1);
    g.beginFill(DEPTH_HEADER_BG);
    g.drawRect(x, layout.top, DEPTH_TRACK_WIDTH, HEADER_HEIGHT);
    g.endFill();
    g.lineStyle(0);
    g.beginFill(DEPTH_TITLE_BG);
    g.drawRect(x, layout.top, DEPTH_TRACK_WIDTH - MINIMAP_WIDTH, 32);
    g.endFill();
    g.beginFill(DEPTH_SCALE_BG);
    g.drawRect(x, layout.top + 32, DEPTH_TRACK_WIDTH - MINIMAP_WIDTH, 24);
    g.endFill();
    g.lineStyle(1, TITLE_DIVIDER, 1);
    g.moveTo(x, layout.top + 32).lineTo(x + DEPTH_TRACK_WIDTH, layout.top + 32);
    g.moveTo(x, layout.top + 56).lineTo(x + DEPTH_TRACK_WIDTH, layout.top + 56);
    g.lineStyle(1, MINIMAP_VIEW, 0.8);
    g.moveTo(x + DEPTH_TRACK_WIDTH - MINIMAP_WIDTH - 1, layout.top);
    g.lineTo(x + DEPTH_TRACK_WIDTH - MINIMAP_WIDTH - 1, layout.top + Math.min(HEADER_HEIGHT + layout.plotHeight, canvasHeight));
    ctx.root.addChild(g);

    const headerWidth = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
    const wellName = well.wellName?.trim() || 'MD';
    const title = new PIXI.Text(wellName.length > 8 ? `${wellName.substring(0, 7)}…` : wellName, labelStyle(12, 0xe5e7eb, '700'));
    title.anchor.set(0.5, 0);
    title.x = x + headerWidth / 2;
    title.y = layout.top + 6;
    ctx.root.addChild(title);
    const unit = new PIXI.Text(ctx.unitSystem ? `(${ctx.unitSystem.toUpperCase()})` : '(--)', labelStyle(10, 0x94a3b8, '400'));
    unit.anchor.set(0.5, 0);
    unit.x = x + headerWidth / 2;
    unit.y = layout.top + 22;
    ctx.root.addChild(unit);
    const pixelsPerInch = 96;
    const pixelsPerCm = pixelsPerInch / 2.54;
    const pixelsPerReference = ctx.unitSystem === 'm' ? pixelsPerCm : pixelsPerInch;
    const unitsPerReference = ctx.unitSystem === 'm' ? 100 : ctx.unitSystem === 'ft' ? 12 : 1;
    const rawScale = (pixelsPerReference / Math.max(pixelsPerUnit, 0.001)) * unitsPerReference;
    const roundedScale = rawScale < 10 ? Math.round(rawScale) : Math.round(rawScale / 10) * 10;
    const scaleText = new PIXI.Text(`1:${Math.max(1, roundedScale)}`, labelStyle(11, 0xe2e8f0));
    scaleText.anchor.set(0.5, 0);
    scaleText.x = x + headerWidth / 2;
    scaleText.y = layout.top + 38;
    ctx.root.addChild(scaleText);
    const depthLabel = new PIXI.Text('DEPTH', uiLabelStyle(10, 0x94a3b8));
    depthLabel.anchor.set(0.5, 0);
    depthLabel.x = x + headerWidth / 2;
    depthLabel.y = layout.top + 66;
    ctx.root.addChild(depthLabel);

    if (span > 0) {
      const majorInterval = chooseDepthInterval(pixelsPerUnit, ctx.unitSystem);
      const minorInterval = majorInterval / 5;
      const rightEdge = x + headerWidth - 4;
      const ticks = new PIXI.Graphics();
      const minorPx = minorInterval * pixelsPerUnit;
      if (minorPx >= 6) {
        const start = Math.ceil(depthFrom / minorInterval);
        const end = Math.floor(depthTo / minorInterval);
        ticks.lineStyle(1, MINOR_TICK, 1);
        for (let i = start; i <= end; i += 1) {
          if (i % 5 === 0) continue;
          const depth = i * minorInterval;
          const y = layout.top + HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
          if (y <= layout.top + HEADER_HEIGHT || y >= layout.top + HEADER_HEIGHT + layout.plotHeight) continue;
          ticks.moveTo(rightEdge - 18, y);
          ticks.lineTo(rightEdge, y);
        }
      }
      const majorStart = Math.ceil(depthFrom / majorInterval);
      const majorEnd = Math.floor(depthTo / majorInterval);
      ticks.lineStyle(1, MAJOR_TICK, 1);
      for (let i = majorStart; i <= majorEnd; i += 1) {
        const depth = i * majorInterval;
        const y = layout.top + HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
        if (y <= layout.top + HEADER_HEIGHT || y >= layout.top + HEADER_HEIGHT + layout.plotHeight) continue;
        ticks.moveTo(x + 4, y);
        ticks.lineTo(rightEdge, y);
        const label = new PIXI.Text(depth.toFixed(0), labelStyle(11, 0xe2e8f0));
        label.x = x + Math.max(0, (headerWidth - label.width) / 2);
        label.y = y - 7;
        ctx.root.addChild(label);
      }
      ctx.root.addChild(ticks);
    }

    const full = ctx.doc?.masterViewport;
    const mm = new PIXI.Graphics();
    mm.beginFill(MINIMAP_BG);
    mm.drawRect(x + DEPTH_TRACK_WIDTH - MINIMAP_WIDTH, layout.top + HEADER_HEIGHT, MINIMAP_WIDTH, layout.plotHeight);
    mm.endFill();
    if (full && full.depthTo > full.depthFrom) {
      const fullSpan = Math.max(full.depthTo - full.depthFrom, 1);
      const y0 = layout.top + HEADER_HEIGHT + ((depthFrom - full.depthFrom) / fullSpan) * layout.plotHeight;
      const y1 = layout.top + HEADER_HEIGHT + ((depthTo - full.depthFrom) / fullSpan) * layout.plotHeight;
      mm.beginFill(MINIMAP_VIEW, 0.55);
      mm.drawRect(x + DEPTH_TRACK_WIDTH - MINIMAP_WIDTH, Math.max(y0, layout.top + HEADER_HEIGHT), MINIMAP_WIDTH, Math.max(4, y1 - y0));
      mm.endFill();
    }
    ctx.root.addChild(mm);
  }
}
