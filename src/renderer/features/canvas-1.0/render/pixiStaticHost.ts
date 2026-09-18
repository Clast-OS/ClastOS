/**
 * Pixi host — Canvas_1.0 renderer with classic-canvas visual parity.
 *
 * Layout (left → right, one block per distinct wellId in first-appearance
 * order, exactly like the classic engine's rebuildTracks):
 *   [DepthTrack 80px][Track …][Track …] ←separatorGap→ [DepthTrack 80px][Track …]
 *
 * Every visual constant is lifted from the classic tree so the same canvas
 * opens identically in both engines (checklist R-1…R-9).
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
  distanceToSegment,
  findNearestDepth,
  interpolateValueAtDepth,
  isInvalidSample,
  type Point,
} from './fillSegments';
import {
  BACKGROUND,
  CROSSHAIR_COLOR,
  CURVE_HIT_DISTANCE,
  DEFAULT_WELL_SEPARATOR_GAP,
  DEPTH_TRACK_WIDTH,
  GRID_COLOR,
  HEADER_BG,
  HEADER_BORDER,
  HEADER_HEIGHT,
  SELECTION_BORDER,
  SELECTION_COLOR_FALLBACK,
  SHADING_ROW_HEIGHT,
  TITLE_DIVIDER,
  TRACK_TITLE_HEIGHT,
  ZONE_CROSSHAIR_COLOR,
  headerTemplate,
  labelStyle,
  panelLabelStyle,
  uiLabelStyle,
  type CurvePoints,
  type PanelLayout,
  type TrackLayout,
} from './pixiHostContext';
import { drawDepthTracks } from './pixiDepthTrack';
import { layoutPanelWells } from './pixiWellLayout';

const CAPABILITIES: CanvasHostCapabilities = {
  staticRender: true,
  navigation: true,
  curveInteraction: true,
  trackOps: true,
  zoneTracks: true,
};

export class PixiStaticHost implements CanvasHost {
  readonly capabilities = CAPABILITIES;

  private app: PIXI.Application | null = null;
  private container: HTMLElement | null = null;
  private root = new PIXI.Container();
  private doc: CanvasDocument | null = null;
  private data: ReadonlyMap<string, CurveData> = new Map();
  private viewport: Canvas1Viewport = { depthFrom: 0, depthTo: 1000 };
  private selection: Canvas1Selection = { depths: [], wellId: null, source: null };
  /** Track/curve selection mirrored from the store for borders and hit styling. */
  private selectionTrackId: string | null = null;
  private selectionCurveInstanceId: string | null = null;
  private selectionColor = SELECTION_COLOR_FALLBACK;
  private crosshairEnabled = true;
  private hoverDepth: number | null = null;
  private zones: ReadonlyMap<string, ZoneSlotView[]> = new Map();
  private tops: FormationTopView[] = [];
  private unitSystem: 'ft' | 'm' | null = null;
  private zoneCreationActive = false;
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
      this.hoverDepth = this.depthAt(e.clientY);
      for (const cb of this.cursorCallbacks) cb(this.hoverDepth);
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

  /** Mirror the store's track/curve selection for header borders + line width. */
  setUiSelection(trackId: string | null, curveInstanceId: string | null): void {
    this.selectionTrackId = trackId;
    this.selectionCurveInstanceId = curveInstanceId;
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

  setUnitSystem(unit: 'ft' | 'm' | null): void {
    this.unitSystem = unit;
    this.render();
  }

  setZoneCreationActive(active: boolean): void {
    this.zoneCreationActive = active;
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
      const localY = y - layout.top;
      const depth =
        localY >= HEADER_HEIGHT
          ? layout.depthFrom + ((localY - HEADER_HEIGHT) / layout.plotHeight) * (layout.depthTo - layout.depthFrom)
          : null;
      let trackId: string | null = null;
      let instanceId: string | null = null;
      let subItem: CanvasHit['subItem'] = null;

      // In-plot: nearest polyline across every track wins (legacy hit rule).
      if (localY > HEADER_HEIGHT) {
        let best = CURVE_HIT_DISTANCE;
        for (const cp of this.curvePoints) {
          if (cp.panelIndex !== layout.panelIndex) continue;
          for (let i = 1; i < cp.points.length; i += 1) {
            const a = cp.points[i - 1];
            const b = cp.points[i];
            if (!a || !b) continue;
            const d = distanceToSegment({ x, y: localY }, a, b);
            if (d < best) {
              best = d;
              trackId = cp.trackId;
              instanceId = cp.instanceId;
              subItem = 'curve';
            }
          }
        }
        if (!trackId) {
          // Fall back to the track under the cursor so empty areas still select.
          for (const t of layout.tracks) {
            if (t.isDepthTrack) continue;
            if (x >= t.x && x <= t.x + t.width) {
              trackId = t.trackId;
              break;
            }
          }
        }
      } else {
        // Header area: shading strips sit between rowStart and rowStart+N*21.
        for (const t of layout.tracks) {
          if (t.isDepthTrack) continue;
          if (x < t.x || x > t.x + t.width) continue;
          trackId = t.trackId;
          const doc = this.doc;
          const track = doc?.panels?.[layout.panelIndex]?.tracks?.find((tt) => tt.trackId === t.trackId);
          if (!track) break;
          const template = headerTemplate(track.headerTemplate);
          const curves = track.curves ?? [];
          const activeShadings = curves
            .filter((c) => c.fill && c.fill.mode !== 'none')
            .sort((a, b) => (a.fill?.order ?? Number.MAX_SAFE_INTEGER) - (b.fill?.order ?? Number.MAX_SAFE_INTEGER));
          if (localY >= template.rowStart && localY < template.rowStart + activeShadings.length * SHADING_ROW_HEIGHT) {
            const idx = Math.floor((localY - template.rowStart) / SHADING_ROW_HEIGHT);
            instanceId = activeShadings[idx]?.instanceId ?? null;
            subItem = instanceId ? 'shading' : null;
          } else if (localY >= template.rowStart + activeShadings.length * SHADING_ROW_HEIGHT) {
            const headerCurves = curves;
            const idx = Math.floor((localY - (template.rowStart + activeShadings.length * SHADING_ROW_HEIGHT)) / template.rowHeight);
            instanceId = headerCurves[idx]?.instanceId ?? null;
            subItem = instanceId ? 'curve' : null;
          }
          break;
        }
      }
      if (!trackId && depth === null && localY > HEADER_HEIGHT) return null;
      return { panelIndex: layout.panelIndex, panelTop: layout.top, trackId, instanceId, depth, subItem };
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
      const viewport = panel.linkedToMaster ? this.viewport : (panel.viewport ?? this.viewport);
      const plotHeight = Math.max(0, Math.min(panelHeight, height - top) - HEADER_HEIGHT);
      if (plotHeight <= 0) return;
      const span = Math.max(1, viewport.depthTo - viewport.depthFrom);
      const pixelsPerUnit = plotHeight / span;
      const layout: PanelLayout = {
        panelIndex,
        top,
        height: HEADER_HEIGHT + plotHeight,
        plotHeight,
        depthFrom: viewport.depthFrom,
        depthTo: viewport.depthTo,
        pixelsPerUnit,
        tracks: [],
        wells: [],
      };
      this.layouts.push(layout);
      layoutPanelWells(this.doc, layout, panel.tracks ?? []);
      drawDepthTracks({ root: this.root, doc: this.doc, unitSystem: this.unitSystem }, layout, height);
      for (const track of panel.tracks ?? []) {
        const tl = layout.tracks.find((t) => t.trackId === track.trackId);
        if (!tl || tl.isDepthTrack) continue;
        if (track.trackType === 'zones') this.drawZoneTrack(layout, tl, track);
        else this.drawCurveTrack(layout, tl, track);
      }
      this.drawTops(layout);
      this.drawCrosshair(layout);
      this.drawWellSeparators(layout, height);
    });
  }

  /** Selected-depth bands in the shared selection color (classic @0.15). */
  private drawSelectionBands(layout: PanelLayout, x: number, width: number): void {
    if (this.selection.depths.length === 0) return;
    const { top, plotHeight, depthFrom, depthTo, pixelsPerUnit } = layout;
    const g = new PIXI.Graphics();
    g.beginFill(parseHexColor(this.selectionColor), 0.15);
    for (const key of this.selection.depths) {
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
    this.root.addChild(g);
  }

  /** Classic curve track: header bg, title divider, grid, headers, curves, fills. */
  private drawCurveTrack(layout: PanelLayout, tl: TrackLayout, track: Track): void {
    const { top, plotHeight, pixelsPerUnit } = layout;
    const x = tl.x;
    const width = tl.width;
    const bottom = top + HEADER_HEIGHT + plotHeight;
    const curves = track.curves ?? [];
    const template = headerTemplate(track.headerTemplate);
    const isSelected = this.selectionTrackId === track.trackId;

    // Header background + selection border + title divider + panel label.
    const headerBg = new PIXI.Graphics();
    headerBg.beginFill(HEADER_BG);
    headerBg.lineStyle(1, isSelected ? SELECTION_BORDER : HEADER_BORDER, isSelected ? 0.55 : 0.9);
    headerBg.drawRect(x, top, width, HEADER_HEIGHT);
    headerBg.endFill();
    headerBg.lineStyle(1, TITLE_DIVIDER, 1);
    headerBg.moveTo(x, top + TRACK_TITLE_HEIGHT).lineTo(x + width, top + TRACK_TITLE_HEIGHT);
    this.root.addChild(headerBg);
    const label = new PIXI.Text((track.label ?? '').toUpperCase(), panelLabelStyle());
    label.x = x + 8;
    label.y = top + 5;
    this.root.addChild(label);

    // Grid (below curves unless configured above).
    const gridConfig = track.grid ?? { vertical: 'major', horizontal: true };
    this.drawGrid(layout, track, gridConfig, x, width, bottom, isSelected, false);
    this.drawSelectionBands(layout, x, width);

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
      this.root.addChild(strip);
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
      this.root.addChild(lt);
      const border = new PIXI.Graphics();
      border.lineStyle(1, HEADER_BORDER, 1).moveTo(x, rowY + 20).lineTo(x + width, rowY + 20);
      this.root.addChild(border);
      rowY += SHADING_ROW_HEIGHT;
    }

    // Curve header rows.
    const cursorDepth = this.hoverDepth;
    for (const curve of curves) {
      const color = parseHexColor(curve.color);
      const rowTop = rowY;
      rowY += template.rowHeight;
      if (rowTop > top + HEADER_HEIGHT - 12) break;
      const accent = new PIXI.Graphics();
      accent.beginFill(color, 0.14).drawRoundedRect(x + 6, rowTop - 2, width - 12, template.rowHeight - 2, 4).endFill();
      this.root.addChild(accent);
      const scaleLine = new PIXI.Graphics();
      scaleLine.lineStyle(2, color, Math.max(0.75, curve.opacity));
      scaleLine.moveTo(x + 10, rowTop + Math.max(12, Math.floor(template.rowHeight / 2)));
      scaleLine.lineTo(x + width - 10, rowTop + Math.max(12, Math.floor(template.rowHeight / 2)));
      this.root.addChild(scaleLine);
      const nameText = new PIXI.Text(curve.displayName ?? curve.curveName, {
        fontFamily: 'Inter',
        fontSize: curve.labelFontSize ?? 11,
        fontWeight: (curve.labelFontWeight ?? '600') as PIXI.TextStyleFontWeight,
        fontStyle: (curve.labelFontStyle ?? 'normal') as PIXI.TextStyleFontStyle,
        fill: color,
      });
      nameText.x = x + (width - nameText.width) / 2;
      nameText.y = rowTop - 1;
      this.root.addChild(nameText);
      const monoStyle = labelStyle(9, color, '400');
      const minText = new PIXI.Text(formatScaleValue(curve.scaleMin), monoStyle);
      minText.x = x + 10;
      minText.y = rowTop + template.rowHeight - 9;
      this.root.addChild(minText);
      const unitText = new PIXI.Text(curve.unit ?? '', labelStyle(9, color, '400'));
      unitText.x = x + (width - unitText.width) / 2;
      unitText.y = rowTop + template.rowHeight - 9;
      this.root.addChild(unitText);
      const maxText = new PIXI.Text(formatScaleValue(curve.scaleMax), labelStyle(9, color, '400'));
      maxText.x = x + width - maxText.width - 10;
      maxText.y = rowTop + template.rowHeight - 9;
      this.root.addChild(maxText);
      // Live value at the cursor depth (classic template behavior).
      const data = this.data.get(curve.curveId);
      const liveValue = cursorDepth !== null && data ? data.value[findNearestDepth(data.depth, cursorDepth)] ?? null : null;
      if (liveValue !== null) {
        const liveText = new PIXI.Text(
          Number.isFinite(liveValue) ? formatLiveValue(liveValue) : '-',
          labelStyle(10, 0xe2e8f0, '400'),
        );
        liveText.x = x + width - liveText.width - 10;
        liveText.y = rowTop - 1;
        this.root.addChild(liveText);
      }
    }

    // Fills first (below curves), then polylines with retained point maps.
    this.drawFills(layout, track, x, width, curves);
    for (const curve of curves) {
      this.drawCurve(layout, track, curve, x, width);
    }
    void pixelsPerUnit;
  }

  /** Classic grid: vertical majors/minors/custom + log ticks + horizontal lines. */
  private drawGrid(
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
        positions = isLog && scaleCurve ? this.logTicks(scaleCurve.scaleMin, scaleCurve.scaleMax, true) : [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
      } else if (gridConfig.vertical === 'custom') {
        const divisions = Math.max(2, Math.min(12, gridConfig.verticalDivisions ?? 4));
        positions = Array.from({ length: divisions - 1 }, (_, idx) => (idx + 1) / divisions);
      } else {
        positions = isLog && scaleCurve ? this.logTicks(scaleCurve.scaleMin, scaleCurve.scaleMax, false) : [0.25, 0.5, 0.75];
      }
      if (scaleCurve?.scaleReversed) positions = positions.map((v) => 1 - v);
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
    this.root.addChild(grid);
  }

  private logTicks(scaleMin: number, scaleMax: number, minor: boolean): number[] {
    const logMin = Math.log10(Math.max(scaleMin, 1e-6));
    const logMax = Math.log10(Math.max(scaleMax, 1e-6));
    const minExp = Math.floor(logMin);
    const maxExp = Math.ceil(logMax);
    const ticks: number[] = [];
    for (let exp = minExp; exp <= maxExp; exp += 1) {
      const mults = minor ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [1];
      for (const mult of mults) {
        const value = mult * Math.pow(10, exp);
        const ratio = (Math.log10(value) - logMin) / (logMax - logMin);
        if (ratio > 0 && ratio < 1) ticks.push(ratio);
      }
    }
    return ticks.length > 0 ? ticks : minor ? [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9] : [0.25, 0.5, 0.75];
  }

  /** All fill modes with crossover splitting, ported from the classic engine. */
  private drawFills(layout: PanelLayout, track: Track, x: number, width: number, curves: CurveOnTrack[]): void {
    const { top, plotHeight, depthFrom, depthTo, pixelsPerUnit } = layout;
    const toY = (depth: number) => top + HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
    for (const curve of curves) {
      const fill = curve.fill;
      if (!fill || fill.mode === 'none' || curve.visible === false) continue;
      const points = this.curvePoints.find((cp) => cp.instanceId === curve.instanceId && cp.trackId === track.trackId)?.points;
      if (!points || points.length < 2) continue;
      const posColor = parseHexColor(fill.positiveColor ?? fill.color ?? curve.color);
      const negColor = parseHexColor(fill.negativeColor ?? fill.color ?? curve.color);
      const fillOpacity = fill.opacity ?? 0.15;
      const g = new PIXI.Graphics();
      if (fill.mode === 'between') {
        const target = curves.find((c) => c.instanceId === fill.targetCurveId);
        const targetData = target ? this.data.get(target.curveId) : null;
        const primaryData = this.data.get(curve.curveId);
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
      this.root.addChild(g);
    }
  }

  /** Polyline rendering with null/-9999 breaks, viewport clipping, selection width bump. */
  private drawCurve(layout: PanelLayout, track: Track, curve: CurveOnTrack, x: number, width: number): void {
    const series = this.data.get(curve.curveId);
    if (!series || series.depth.length === 0 || curve.visible === false) return;
    const { top, plotHeight, depthFrom, depthTo, pixelsPerUnit } = layout;
    const color = parseHexColor(curve.color);
    const points: Point[] = [];
    const g = new PIXI.Graphics();
    const isCurveSelected = this.selectionCurveInstanceId === curve.instanceId;
    g.lineStyle({
      width: isCurveSelected ? curve.lineWidth + 1 : curve.lineWidth,
      color,
      alpha: curve.opacity,
      join: PIXI.LINE_JOIN.ROUND,
      cap: PIXI.LINE_CAP.ROUND,
    });
    let penDown = false;
    const n = Math.min(series.depth.length, series.value.length);
    for (let i = 0; i < n; i += 1) {
      const v = series.value[i];
      const depth = series.depth[i];
      if (v === null || v === undefined || depth === undefined || isInvalidSample(v)) {
        penDown = false;
        continue;
      }
      if (depth < depthFrom || depth > depthTo) {
        penDown = false;
        continue;
      }
      const y = top + HEADER_HEIGHT + (depth - depthFrom) * pixelsPerUnit;
      if (y < top + HEADER_HEIGHT || y > top + HEADER_HEIGHT + plotHeight) {
        penDown = false;
        continue;
      }
      const px = x + projectValueToX(v, curve.scaleMin, curve.scaleMax, width, curve.scaleType, curve.scaleReversed);
      points.push({ x: px, y });
      if (!penDown) {
        g.moveTo(px, y);
        penDown = true;
      } else {
        g.lineTo(px, y);
      }
    }
    this.root.addChild(g);
    this.curvePoints.push({ instanceId: curve.instanceId, trackId: track.trackId, wellId: curve.wellId, panelIndex: layout.panelIndex, points });
  }

  /** Zone blocks tinted like the DOM overlay: color @ 40% + white border. */
  private drawZoneTrack(layout: PanelLayout, tl: TrackLayout, track: Track): void {
    const { top, plotHeight, depthFrom, depthTo } = layout;
    const x = tl.x;
    const width = tl.width;
    const bg = new PIXI.Graphics();
    bg.beginFill(0x111827, 1);
    bg.drawRect(x, top, width, HEADER_HEIGHT + plotHeight);
    bg.endFill();
    this.root.addChild(bg);
    const label = new PIXI.Text((track.label ?? 'Zones').toUpperCase(), panelLabelStyle());
    label.x = x + 8;
    label.y = top + 5;
    this.root.addChild(label);
    const slots = this.zones.get(track.trackId) ?? [];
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
      this.root.addChild(block);
      if (clampedBot - clampedTop > 16 && slot.name) {
        const name = new PIXI.Text(slot.name, uiLabelStyle(10, 0xffffff, '500'));
        name.x = x + 8;
        name.y = clampedTop + 3;
        this.root.addChild(name);
      }
    }
  }

  /** Formation tops: confidence-colored lines + name/depth labels. */
  private drawTops(layout: PanelLayout): void {
    if (this.tops.length === 0) return;
    const { top, depthFrom, depthTo, pixelsPerUnit } = layout;
    const colors = { high: 0x22c55e, medium: 0xf59e0b, low: 0xef4444 };
    const totalWidth = layout.tracks.reduce((max, t) => Math.max(max, t.x + t.width), DEPTH_TRACK_WIDTH);
    for (const t of this.tops) {
      if (t.depth < depthFrom || t.depth > depthTo) continue;
      const y = top + HEADER_HEIGHT + (t.depth - depthFrom) * pixelsPerUnit;
      const g = new PIXI.Graphics();
      g.lineStyle(1, colors[t.confidence] ?? colors.medium, 0.8);
      g.moveTo(DEPTH_TRACK_WIDTH, y);
      g.lineTo(totalWidth, y);
      this.root.addChild(g);
      const nameText = new PIXI.Text(t.name, labelStyle(10, 0xffffff, '500'));
      nameText.x = DEPTH_TRACK_WIDTH + 8;
      nameText.y = y - 6;
      this.root.addChild(nameText);
      const depthText = new PIXI.Text(`${t.depth.toFixed(1)}m`, labelStyle(9, 0x94a3b8, '400'));
      depthText.x = DEPTH_TRACK_WIDTH + 8 + nameText.width + 8;
      depthText.y = y - 5;
      this.root.addChild(depthText);
    }
  }

  /** Horizontal crosshair line across the plot area (green during zone creation). */
  private drawCrosshair(layout: PanelLayout): void {
    if (!this.crosshairEnabled || this.hoverDepth === null) return;
    const { top, depthFrom, depthTo, pixelsPerUnit } = layout;
    const d = this.hoverDepth;
    if (d === null || !Number.isFinite(d) || d < depthFrom || d > depthTo) return;
    const y = top + HEADER_HEIGHT + (d - depthFrom) * pixelsPerUnit;
    const g = new PIXI.Graphics();
    g.lineStyle(1, this.zoneCreationActive ? ZONE_CROSSHAIR_COLOR : CROSSHAIR_COLOR, 0.5);
    g.moveTo(0, y);
    g.lineTo(this.container?.clientWidth ?? DEPTH_TRACK_WIDTH, y);
    this.root.addChild(g);
  }

  /** Vertical blue separator centred in each inter-well gap (multi-well only). */
  private drawWellSeparators(layout: PanelLayout, canvasHeight: number): void {
    if (layout.wells.length <= 1) return;
    const gap = this.doc?.wellSeparatorWidth ?? DEFAULT_WELL_SEPARATOR_GAP;
    const g = new PIXI.Graphics();
    g.lineStyle(2, SELECTION_BORDER, 0.45);
    for (let i = 1; i < layout.wells.length; i += 1) {
      const well = layout.wells[i];
      if (!well) continue;
      const sx = well.depthTrackX - gap / 2;
      g.moveTo(sx, 0);
      g.lineTo(sx, canvasHeight);
    }
    this.root.addChild(g);
  }
}
