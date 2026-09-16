/**
 * Pixi host — Canvas_1.0 renderer. Draws every panel stacked vertically:
 * depth ruler, track headers, grid, curves, fills, zone blocks, formation
 * tops, selection bands, crosshair, minimap strip.
 *
 * Dumb by design: all gesture interpretation lives in the view. The host
 * only renders state (setters) and answers geometry queries (depthAt,
 * hitTest) from the layout it last rendered.
 */
import * as PIXI from 'pixi.js';

import type {
  CanvasHit,
  CanvasHost,
  CanvasHostCapabilities,
  CursorDepthCallback,
  FormationTopView,
  ZoneSlotView,
} from '../host';
import type {
  Canvas1Selection,
  Canvas1Viewport,
  CanvasDocument,
  CurveData,
  CurveOnTrack,
  Track,
} from '../types';
import { parseHexColor, pickDepthInterval, projectDepthToY, projectValueToX } from './scales';

const DEPTH_TRACK_WIDTH = 80;
const HEADER_HEIGHT = 108;
const MINIMAP_WIDTH = 8;
const BACKGROUND = 0x0f1117;
const GRID_COLOR = 0x1e2530;
const LABEL_COLOR = 0xe2e8f0;
const SECONDARY_LABEL = 0x64748b;
const SELECTION_COLOR_FALLBACK = '#8B5CF6';
const RENDER_BREAKS = new Set([-9999, -999.25]);
const MIN_TRACK_WIDTH = 60;
const CROSSHAIR_COLOR = 0x3b82f6;

const CAPABILITIES: CanvasHostCapabilities = {
  staticRender: true,
  navigation: true,
  curveInteraction: true,
  trackOps: true,
  zoneTracks: true,
};

interface CurvePoints {
  instanceId: string;
  trackId: string;
  panelIndex: number;
  color: number;
  width: number;
  points: Array<{ x: number; y: number }>;
}

interface PanelLayout {
  panelIndex: number;
  top: number;
  height: number;
  plotHeight: number;
  depthFrom: number;
  depthTo: number;
  trackOffsets: Array<{ trackId: string; x: number; width: number }>;
}

function labelStyle(size: number, fill: number): PIXI.TextStyle {
  return new PIXI.TextStyle({ fontFamily: 'JetBrains Mono, monospace', fontSize: size, fill });
}

function uiLabelStyle(size: number, fill: number): PIXI.TextStyle {
  return new PIXI.TextStyle({ fontFamily: 'Inter, sans-serif', fontSize: size, fill });
}

export class PixiStaticHost implements CanvasHost {
  readonly capabilities = CAPABILITIES;

  private app: PIXI.Application | null = null;
  private container: HTMLElement | null = null;
  private root = new PIXI.Container();
  private doc: CanvasDocument | null = null;
  private data: ReadonlyMap<string, CurveData> = new Map();
  private viewport: Canvas1Viewport = { depthFrom: 0, depthTo: 1000 };
  private selection: Canvas1Selection = { depths: [], wellId: null, source: null };
  private selectionColor = SELECTION_COLOR_FALLBACK;
  private crosshairEnabled = true;
  private hoverDepth: number | null = null;
  private zones: ReadonlyMap<string, ZoneSlotView[]> = new Map();
  private tops: FormationTopView[] = [];
  private cursorCallbacks = new Set<CursorDepthCallback>();
  private resizeObserver: ResizeObserver | null = null;
  private onPointerMove: ((e: PointerEvent) => void) | null = null;
  private onPointerLeave: (() => void) | null = null;
  private layouts: PanelLayout[] = [];
  private curvePoints: CurvePoints[] = [];

  mount(container: HTMLElement): void {
    if (this.app) return;
    this.container = container;
    this.app = new PIXI.Application({
      width: container.clientWidth,
      height: container.clientHeight,
      backgroundColor: BACKGROUND,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    const view = this.app.view as HTMLCanvasElement;
    view.style.position = 'absolute';
    view.style.inset = '0';
    view.style.width = '100%';
    view.style.height = '100%';
    view.style.display = 'block';
    container.appendChild(view);
    this.app.stage.addChild(this.root);

    this.onPointerMove = (e: PointerEvent) => {
      const depth = this.depthAt(e.clientY);
      this.hoverDepth = depth;
      for (const cb of this.cursorCallbacks) cb(depth);
      this.render();
    };
    this.onPointerLeave = () => {
      this.hoverDepth = null;
      for (const cb of this.cursorCallbacks) cb(null);
      this.render();
    };
    view.addEventListener('pointermove', this.onPointerMove);
    view.addEventListener('pointerleave', this.onPointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.render());
    this.resizeObserver.observe(container);
    this.render();
  }

  destroy(): void {
    if (this.app && this.container) {
      const view = this.app.view as HTMLCanvasElement;
      if (this.onPointerMove) view.removeEventListener('pointermove', this.onPointerMove);
      if (this.onPointerLeave) view.removeEventListener('pointerleave', this.onPointerLeave);
      this.onPointerMove = null;
      this.onPointerLeave = null;
      if (view.parentElement === this.container) this.container.removeChild(view);
      this.app.destroy(true, { children: true, texture: true, baseTexture: true });
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.cursorCallbacks.clear();
    this.layouts = [];
    this.curvePoints = [];
    this.app = null;
    this.container = null;
  }

  setDocument(doc: CanvasDocument | null, data: ReadonlyMap<string, CurveData>): void {
    this.doc = doc;
    this.data = data;
    this.render();
  }

  setViewport(viewport: Canvas1Viewport): void {
    this.viewport = viewport;
    this.render();
  }

  setSelection(selection: Canvas1Selection, color: string): void {
    this.selection = selection;
    this.selectionColor = color;
    this.render();
  }

  setCrosshairEnabled(enabled: boolean): void {
    this.crosshairEnabled = enabled;
    this.render();
  }

  setZones(slotsByTrackId: ReadonlyMap<string, ZoneSlotView[]>): void {
    this.zones = slotsByTrackId;
    this.render();
  }

  setFormationTops(tops: FormationTopView[]): void {
    this.tops = tops;
    this.render();
  }

  onCursorDepth(callback: CursorDepthCallback): () => void {
    this.cursorCallbacks.add(callback);
    return () => {
      this.cursorCallbacks.delete(callback);
    };
  }

  depthAt(clientY: number): number | null {
    const view = this.app?.view as HTMLCanvasElement | undefined;
    if (!view) return null;
    const rect = view.getBoundingClientRect();
    const y = clientY - rect.top;
    for (const layout of this.layouts) {
      if (y >= layout.top + HEADER_HEIGHT && y <= layout.top + HEADER_HEIGHT + layout.plotHeight) {
        const span = layout.depthTo - layout.depthFrom;
        if (span <= 0) return null;
        return layout.depthFrom + ((y - layout.top - HEADER_HEIGHT) / layout.plotHeight) * span;
      }
    }
    return null;
  }

  hitTest(clientX: number, clientY: number): CanvasHit | null {
    const view = this.app?.view as HTMLCanvasElement | undefined;
    if (!view) return null;
    const rect = view.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (const layout of this.layouts) {
      if (y < layout.top || y > layout.top + HEADER_HEIGHT + layout.plotHeight) continue;
      const depth =
        y >= layout.top + HEADER_HEIGHT
          ? layout.depthFrom +
            ((y - layout.top - HEADER_HEIGHT) / layout.plotHeight) * (layout.depthTo - layout.depthFrom)
          : null;
      let trackId: string | null = null;
      for (const t of layout.trackOffsets) {
        if (x >= t.x && x <= t.x + t.width) {
          trackId = t.trackId;
          break;
        }
      }
      let instanceId: string | null = null;
      if (trackId) {
        let best = 10;
        for (const cp of this.curvePoints) {
          if (cp.panelIndex !== layout.panelIndex || cp.trackId !== trackId) continue;
          for (const p of cp.points) {
            const d = Math.hypot(p.x - x, p.y - y);
            if (d < best) {
              best = d;
              instanceId = cp.instanceId;
            }
          }
        }
      }
      return { panelIndex: layout.panelIndex, panelTop: layout.top, trackId, instanceId, depth };
    }
    return null;
  }

  // -- render ---------------------------------------------------------------

  private render(): void {
    const app = this.app;
    const container = this.container;
    if (!app || !container) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return;
    app.renderer.resize(width, height);
    this.root.removeChildren();
    this.layouts = [];
    this.curvePoints = [];

    const panels = this.doc?.panels ?? [];
    if (panels.length === 0) return;
    const panelHeight = Math.max(200, height / panels.length);
    panels.forEach((panel, panelIndex) => {
      const top = panelIndex * panelHeight;
      const viewport = panel.viewport ?? this.viewport;
      const plotHeight = Math.max(0, Math.min(panelHeight, height - top) - HEADER_HEIGHT);
      if (plotHeight <= 0) return;
      const layout: PanelLayout = {
        panelIndex,
        top,
        height: HEADER_HEIGHT + plotHeight,
        plotHeight,
        depthFrom: viewport.depthFrom,
        depthTo: viewport.depthTo,
        trackOffsets: [],
      };
      this.layouts.push(layout);
      this.drawDepthRuler(layout, plotHeight);
      let x = DEPTH_TRACK_WIDTH;
      for (const track of panel.tracks ?? []) {
        const trackWidth = Math.max(MIN_TRACK_WIDTH, track.width || 180);
        layout.trackOffsets.push({ trackId: track.trackId, x, width: trackWidth });
        if (track.trackType === 'zones') {
          this.drawZoneTrack(layout, x, trackWidth, track.trackId);
        } else {
          this.drawCurveTrack(layout, x, trackWidth, track, panelIndex);
        }
        x += trackWidth;
      }
      this.drawTops(layout, x);
      this.drawCrosshair(layout);
      this.drawMinimap(layout);
    });
  }

  private drawDepthRuler(layout: PanelLayout, plotHeight: number): void {
    const { depthFrom, depthTo, top } = layout;
    const span = depthTo - depthFrom;
    if (span <= 0) return;
    const pixelsPerUnit = plotHeight / span;
    const g = new PIXI.Graphics();
    const interval = pickDepthInterval(pixelsPerUnit);
    const first = Math.ceil(depthFrom / interval) * interval;
    const style = labelStyle(11, LABEL_COLOR);
    for (let d = first; d <= depthTo; d += interval) {
      const y = top + HEADER_HEIGHT + projectDepthToY(d, depthFrom, depthTo, plotHeight);
      g.lineStyle(1, 0x3d5a7a, 1);
      g.moveTo(DEPTH_TRACK_WIDTH - 14, y);
      g.lineTo(DEPTH_TRACK_WIDTH, y);
      const label = new PIXI.Text(d.toFixed(0), style);
      label.x = 8;
      label.y = y - 8;
      this.root.addChild(label);
    }
    const title = new PIXI.Text('DEPTH', uiLabelStyle(10, SECONDARY_LABEL));
    title.x = 8;
    title.y = top + 8;
    this.root.addChild(g, title);
  }

  private drawCurveTrack(
    layout: PanelLayout,
    x: number,
    width: number,
    track: Track,
    panelIndex: number,
  ): void {
    const { top, plotHeight } = layout;
    const curves = (track.curves ?? []).filter((c) => c.visible !== false);

    const header = new PIXI.Graphics();
    header.beginFill(0x161b22, 1);
    header.drawRect(x, top, width, HEADER_HEIGHT);
    header.endFill();
    this.root.addChild(header);
    const label = new PIXI.Text(track.label ?? 'Track', uiLabelStyle(9, SECONDARY_LABEL));
    label.x = x + 8;
    label.y = top + 5;
    this.root.addChild(label);

    const grid = new PIXI.Graphics();
    grid.lineStyle(1, GRID_COLOR, 1);
    for (const f of [0.25, 0.5, 0.75]) {
      const gx = x + f * width;
      grid.moveTo(gx, top + HEADER_HEIGHT);
      grid.lineTo(gx, top + HEADER_HEIGHT + plotHeight);
    }
    this.root.addChild(grid);

    this.drawSelectionBands(x, width, layout);

    const rowHeight = track.headerTemplate === 'compact' ? 22 : 28;
    curves.forEach((curve, i) => {
      const rowTop = top + 22 + i * rowHeight;
      if (rowTop > top + HEADER_HEIGHT - 12) return;
      const color = parseHexColor(curve.color);
      const row = new PIXI.Graphics();
      row.beginFill(color, 0.14);
      row.drawRoundedRect(x + 6, rowTop - 2, width - 12, rowHeight - 2, 4);
      row.endFill();
      this.root.addChild(row);
      const name = new PIXI.Text(curve.displayName || curve.curveName, uiLabelStyle(11, color));
      name.x = x + width / 2 - name.width / 2;
      name.y = rowTop;
      this.root.addChild(name);
      const scale = new PIXI.Text(
        `${formatScale(curve.scaleMin)} ${curve.unit ?? ''} ${formatScale(curve.scaleMax)}`,
        labelStyle(9, color),
      );
      scale.x = x + width / 2 - scale.width / 2;
      scale.y = rowTop + 13;
      this.root.addChild(scale);
    });

    for (const curve of curves) {
      this.drawCurve(x, width, curve, layout, panelIndex, track.trackId);
    }
    this.drawFills(x, width, layout, panelIndex, track.trackId, curves);
  }

  private drawCurve(
    x: number,
    width: number,
    curve: CurveOnTrack,
    layout: PanelLayout,
    panelIndex: number,
    trackId: string,
  ): void {
    const series = this.data.get(curve.curveId);
    if (!series || series.depth.length === 0) return;
    const { top, plotHeight, depthFrom, depthTo } = layout;
    const color = parseHexColor(curve.color);
    const points: Array<{ x: number; y: number }> = [];
    const g = new PIXI.Graphics();
    g.lineStyle({ width: curve.lineWidth ?? 2, color, alpha: curve.opacity ?? 1 });
    let penDown = false;
    const n = Math.min(series.depth.length, series.value.length);
    for (let i = 0; i < n; i += 1) {
      const v = series.value[i];
      if (v === undefined || v === null || Number.isNaN(v) || RENDER_BREAKS.has(v)) {
        penDown = false;
        continue;
      }
      const px = x + projectValueToX(v, curve.scaleMin, curve.scaleMax, width, curve.scaleType, curve.scaleReversed);
      const py = top + HEADER_HEIGHT + projectDepthToY(series.depth[i] ?? depthFrom, depthFrom, depthTo, plotHeight);
      points.push({ x: px, y: py });
      if (!penDown) {
        g.moveTo(px, py);
        penDown = true;
      } else {
        g.lineTo(px, py);
      }
    }
    this.root.addChild(g);
    this.curvePoints.push({ instanceId: curve.instanceId, trackId, panelIndex, color, width: curve.lineWidth ?? 2, points });
  }

  private drawFills(
    x: number,
    width: number,
    layout: PanelLayout,
    panelIndex: number,
    trackId: string,
    curves: CurveOnTrack[],
  ): void {
    for (const curve of curves) {
      const fill = curve.fill;
      if (!fill || fill.mode === 'none' || curve.visible === false) continue;
      if (fill.mode === 'between') {
        this.drawBetweenFill(x, width, curve, layout, panelIndex, trackId, curves);
      } else {
        this.drawBoundaryFill(x, width, curve, layout);
      }
    }
  }

  private curvePointList(curve: CurveOnTrack): Array<{ x: number; y: number; depth: number; value: number }> {
    const series = this.data.get(curve.curveId);
    if (!series) return [];
    const out: Array<{ x: number; y: number; depth: number; value: number }> = [];
    const n = Math.min(series.depth.length, series.value.length);
    for (let i = 0; i < n; i += 1) {
      const v = series.value[i];
      const d = series.depth[i];
      if (v === undefined || v === null || d === undefined || Number.isNaN(v) || RENDER_BREAKS.has(v)) continue;
      out.push({ x: projectValueToX(v, curve.scaleMin, curve.scaleMax, 1, curve.scaleType, curve.scaleReversed), y: d, depth: d, value: v });
    }
    return out;
  }

  private drawBoundaryFill(x: number, width: number, curve: CurveOnTrack, layout: PanelLayout): void {
    const fill = curve.fill;
    if (!fill) return;
    const { top, plotHeight, depthFrom, depthTo } = layout;
    const refX =
      fill.mode === 'left' ? 0 : fill.mode === 'right' ? 1 : projectValueToX(fill.referenceValue ?? 0, curve.scaleMin, curve.scaleMax, 1, curve.scaleType, curve.scaleReversed);
    const pts = this.curvePointList(curve);
    if (pts.length === 0) return;
    const posColor = parseHexColor(fill.positiveColor ?? fill.color ?? curve.color);
    const negColor = parseHexColor(fill.negativeColor ?? fill.color ?? curve.color);
    const opacity = fill.opacity ?? 0.15;
    const toY = (d: number) => top + HEADER_HEIGHT + projectDepthToY(d, depthFrom, depthTo, plotHeight);
    const refPx = x + Math.min(1, Math.max(0, refX)) * width;
    const bands: Array<{ color: number; poly: number[] }> = [];
    let current: number[] = [];
    let currentSide: boolean | null = null;
    const flush = () => {
      if (current.length >= 6 && currentSide !== null) {
        const firstY = current[1] ?? 0;
        const lastY = current[current.length - 1] ?? 0;
        bands.push({
          color: currentSide ? posColor : negColor,
          poly: [refPx, firstY, ...current, refPx, lastY],
        });
      }
      current = [];
      currentSide = null;
    };
    for (const p of pts) {
      const px = x + p.x * width;
      const side = px >= refPx;
      if (currentSide === null) currentSide = side;
      if (side !== currentSide) flush();
      if (currentSide === null) currentSide = side;
      current.push(px, toY(p.depth));
    }
    flush();
    const g = new PIXI.Graphics();
    for (const band of bands) {
      g.beginFill(band.color, opacity);
      g.drawPolygon(band.poly);
      g.endFill();
    }
    this.root.addChild(g);
  }

  private drawBetweenFill(
    x: number,
    width: number,
    curve: CurveOnTrack,
    layout: PanelLayout,
    panelIndex: number,
    trackId: string,
    curves: CurveOnTrack[],
  ): void {
    void panelIndex;
    void trackId;
    const fill = curve.fill;
    const target = curves.find((c) => c.instanceId === fill?.targetCurveId);
    if (!fill || !target) return;
    const a = this.curvePointList(curve);
    const b = this.curvePointList(target);
    if (a.length < 2 || b.length < 2) return;
    const { top, plotHeight, depthFrom, depthTo } = layout;
    const toX = (nx: number) => x + Math.min(1, Math.max(0, nx)) * width;
    const toY = (d: number) => top + HEADER_HEIGHT + projectDepthToY(d, depthFrom, depthTo, plotHeight);
    const interpB = (depth: number): number | null => {
      for (let i = 1; i < b.length; i += 1) {
        const prev = b[i - 1];
        const curr = b[i];
        if (!prev || !curr) continue;
        if ((prev.depth <= depth && depth <= curr.depth) || (curr.depth <= depth && depth <= prev.depth)) {
          const span = curr.depth - prev.depth;
          const t = span === 0 ? 0 : (depth - prev.depth) / span;
          return prev.x + (curr.x - prev.x) * t;
        }
      }
      return null;
    };
    const posColor = parseHexColor(fill.positiveColor ?? fill.color ?? curve.color);
    const negColor = parseHexColor(fill.negativeColor ?? fill.color ?? curve.color);
    const opacity = fill.opacity ?? 0.15;
    const g = new PIXI.Graphics();
    const depths = [...new Set([...a.map((p) => p.depth), ...b.map((p) => p.depth)])].sort((m, n) => m - n);
    const interpA = (depth: number): number | null => {
      for (let i = 1; i < a.length; i += 1) {
        const prev = a[i - 1];
        const curr = a[i];
        if (!prev || !curr) continue;
        if ((prev.depth <= depth && depth <= curr.depth) || (curr.depth <= depth && depth <= prev.depth)) {
          const span = curr.depth - prev.depth;
          const t = span === 0 ? 0 : (depth - prev.depth) / span;
          return prev.x + (curr.x - prev.x) * t;
        }
      }
      return null;
    };
    let topEdge: number[] = [];
    let bottomEdge: number[] = [];
    let side: boolean | null = null;
    const flushPoly = (color: number) => {
      if (topEdge.length >= 6) {
        g.beginFill(color, opacity);
        g.drawPolygon([...topEdge, ...bottomEdge.reverse()]);
        g.endFill();
      }
      topEdge = [];
      bottomEdge = [];
    };
    for (const d of depths) {
      const xa = interpA(d);
      const xb = interpB(d);
      if (xa === null || xb === null) {
        if (side !== null) {
          flushPoly(side ? posColor : negColor);
          side = null;
        }
        continue;
      }
      const nowSide = xa >= xb;
      if (side !== null && nowSide !== side) {
        flushPoly(side ? posColor : negColor);
      }
      side = nowSide;
      topEdge.push(toX(xa), toY(d));
      bottomEdge.push(toX(xb), toY(d));
    }
    if (side !== null) flushPoly(side ? posColor : negColor);
    this.root.addChild(g);
  }

  private drawZoneTrack(layout: PanelLayout, x: number, width: number, trackId: string): void {
    const { top, plotHeight, depthFrom, depthTo } = layout;
    const bg = new PIXI.Graphics();
    bg.beginFill(0x111827, 1);
    bg.drawRect(x, top, width, HEADER_HEIGHT + plotHeight);
    bg.endFill();
    this.root.addChild(bg);
    const label = new PIXI.Text('Zones', uiLabelStyle(9, SECONDARY_LABEL));
    label.x = x + 8;
    label.y = top + 5;
    this.root.addChild(label);
    const slots = this.zones.get(trackId) ?? [];
    const toY = (d: number) => top + HEADER_HEIGHT + projectDepthToY(d, depthFrom, depthTo, plotHeight);
    for (const slot of slots) {
      const topY = toY(Math.min(slot.top, slot.base));
      const botY = toY(Math.max(slot.top, slot.base));
      const clampedTop = Math.max(topY, top + HEADER_HEIGHT);
      const clampedBot = Math.min(botY, top + HEADER_HEIGHT + plotHeight);
      if (clampedBot - clampedTop < 2) continue;
      const block = new PIXI.Graphics();
      block.beginFill(parseHexColor(slot.color ?? '#E74C3C'), 0.55);
      block.drawRoundedRect(x + 4, clampedTop, width - 8, clampedBot - clampedTop, 6);
      block.endFill();
      this.root.addChild(block);
      if (clampedBot - clampedTop > 16 && slot.name) {
        const name = new PIXI.Text(slot.name, uiLabelStyle(10, 0xffffff));
        name.x = x + 8;
        name.y = clampedTop + 3;
        this.root.addChild(name);
      }
    }
  }

  private drawTops(layout: PanelLayout, rightEdge: number): void {
    if (this.tops.length === 0) return;
    const { top, plotHeight, depthFrom, depthTo } = layout;
    const colors = { high: 0x22c55e, medium: 0xf59e0b, low: 0xef4444 };
    for (const t of this.tops) {
      if (t.depth < depthFrom || t.depth > depthTo) continue;
      const y = top + HEADER_HEIGHT + projectDepthToY(t.depth, depthFrom, depthTo, plotHeight);
      const g = new PIXI.Graphics();
      g.lineStyle(1, colors[t.confidence] ?? colors.medium, 0.8);
      g.moveTo(DEPTH_TRACK_WIDTH, y);
      g.lineTo(rightEdge, y);
      this.root.addChild(g);
      const label = new PIXI.Text(`${t.name} ${t.depth.toFixed(1)}`, labelStyle(10, 0xffffff));
      label.x = DEPTH_TRACK_WIDTH + 8;
      label.y = y - 14;
      this.root.addChild(label);
    }
  }

  private drawCrosshair(layout: PanelLayout): void {
    if (!this.crosshairEnabled || this.hoverDepth === null) return;
    const { top, plotHeight, depthFrom, depthTo } = layout;
    const d = this.hoverDepth;
    if (!Number.isFinite(d) || d < depthFrom || d > depthTo) return;
    const y = top + HEADER_HEIGHT + projectDepthToY(d, depthFrom, depthTo, plotHeight);
    const g = new PIXI.Graphics();
    g.lineStyle(1, CROSSHAIR_COLOR, 0.5);
    g.moveTo(DEPTH_TRACK_WIDTH, y);
    g.lineTo(this.container?.clientWidth ?? DEPTH_TRACK_WIDTH, y);
    this.root.addChild(g);
  }

  private drawMinimap(layout: PanelLayout): void {
    const container = this.container;
    if (!container) return;
    const { top, plotHeight } = layout;
    const full = this.doc?.masterViewport;
    const stripX = DEPTH_TRACK_WIDTH - MINIMAP_WIDTH;
    const g = new PIXI.Graphics();
    g.beginFill(0x111827, 1);
    g.drawRect(stripX, top + HEADER_HEIGHT, MINIMAP_WIDTH, plotHeight);
    g.endFill();
    if (full && full.depthTo > full.depthFrom) {
      const y0 = top + HEADER_HEIGHT + ((layout.depthFrom - full.depthFrom) / (full.depthTo - full.depthFrom)) * plotHeight;
      const y1 = top + HEADER_HEIGHT + ((layout.depthTo - full.depthFrom) / (full.depthTo - full.depthFrom)) * plotHeight;
      g.beginFill(0x3b82f6, 0.55);
      g.drawRect(stripX, Math.max(y0, top + HEADER_HEIGHT), MINIMAP_WIDTH, Math.max(4, y1 - y0));
      g.endFill();
    }
    this.root.addChild(g);
  }

  private drawSelectionBands(x: number, width: number, layout: PanelLayout): void {
    if (this.selection.depths.length === 0) return;
    const { top, plotHeight, depthFrom, depthTo } = layout;
    const g = new PIXI.Graphics();
    g.beginFill(parseHexColor(this.selectionColor), 0.15);
    for (const key of this.selection.depths) {
      const sep = key.lastIndexOf('|');
      if (sep < 0) continue;
      const depth = Number(key.slice(sep + 1));
      if (!Number.isFinite(depth) || depth < depthFrom || depth > depthTo) continue;
      const y = top + HEADER_HEIGHT + projectDepthToY(depth, depthFrom, depthTo, plotHeight);
      g.drawRect(x, y - 1, width, 2);
    }
    g.endFill();
    this.root.addChild(g);
  }
}

function formatScale(value: number): string {
  if (!Number.isFinite(value)) return '--';
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 10000 || abs < 0.01)) return value.toExponential(1);
  return String(Math.round(value * 100) / 100);
}
