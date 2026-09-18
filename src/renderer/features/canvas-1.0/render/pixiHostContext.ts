import * as PIXI from 'pixi.js';

import type {
  Canvas1Selection,
  CanvasDocument,
  CurveData,
} from '../types';
import type { FormationTopView, ZoneSlotView } from '../host';
import type { Point } from './fillSegments';

export const DEPTH_TRACK_WIDTH = 80;
export const HEADER_HEIGHT = 108;
export const MINIMAP_WIDTH = 8;
export const TRACK_TITLE_HEIGHT = 18;
export const SHADING_ROW_HEIGHT = 21;
export const CURVE_HIT_DISTANCE = 8;
export const DEFAULT_WELL_SEPARATOR_GAP = 48;

export const BACKGROUND = 0x0f1117;
export const HEADER_BG = 0x161b22;
export const HEADER_BORDER = 0x2d3748;
export const SELECTION_BORDER = 0x3b82f6;
export const TITLE_DIVIDER = 0x233042;
export const GRID_COLOR = 0x1e2530;
export const DEPTH_BODY_BG = 0x0f172a;
export const DEPTH_HEADER_BG = 0x121826;
export const DEPTH_TITLE_BG = 0x0f172a;
export const DEPTH_SCALE_BG = 0x111827;
export const MINOR_TICK = 0x2e4b6a;
export const MAJOR_TICK = 0x3d5a7a;
export const MINIMAP_BG = 0x111827;
export const MINIMAP_VIEW = 0x3b82f6;
export const CROSSHAIR_COLOR = 0x3b82f6;
export const ZONE_CROSSHAIR_COLOR = 0x10b981;
export const SECONDARY_LABEL = 0x64748b;
export const SELECTION_COLOR_FALLBACK = '#8B5CF6';

export interface CurvePoints {
  instanceId: string;
  trackId: string;
  wellId: string;
  panelIndex: number;
  points: Point[];
}

export interface TrackLayout {
  trackId: string;
  wellId: string;
  wellName: string;
  isDepthTrack: boolean;
  x: number;
  width: number;
}

export interface WellLayout {
  wellId: string;
  wellName: string;
  depthTrackX: number;
}

export interface PanelLayout {
  panelIndex: number;
  top: number;
  height: number;
  plotHeight: number;
  depthFrom: number;
  depthTo: number;
  pixelsPerUnit: number;
  tracks: TrackLayout[];
  wells: WellLayout[];
}

export interface RenderContext {
  root: PIXI.Container;
  doc: CanvasDocument | null;
  data: ReadonlyMap<string, CurveData>;
  selection: Canvas1Selection;
  selectionTrackId: string | null;
  selectionCurveInstanceId: string | null;
  selectionColor: string;
  crosshairEnabled: boolean;
  hoverDepth: number | null;
  zones: ReadonlyMap<string, ZoneSlotView[]>;
  tops: FormationTopView[];
  unitSystem: 'ft' | 'm' | null;
  zoneCreationActive: boolean;
  containerWidth: number;
}

export function headerTemplate(template: 'classic' | 'compact' | undefined): { rowStart: number; rowHeight: number } {
  return template === 'compact' ? { rowStart: 22, rowHeight: 24 } : { rowStart: 22, rowHeight: 28 };
}

export function labelStyle(size: number, fill: number, weight: '400' | '500' | '600' | '700' = '600'): PIXI.TextStyle {
  return new PIXI.TextStyle({ fontFamily: 'JetBrains Mono', fontSize: size, fontWeight: weight, fill });
}

export function uiLabelStyle(size: number, fill: number, weight: '400' | '500' | '600' | '700' = '600'): PIXI.TextStyle {
  return new PIXI.TextStyle({ fontFamily: 'Inter', fontSize: size, fontWeight: weight, fill });
}

export function panelLabelStyle(): PIXI.TextStyle {
  return new PIXI.TextStyle({ fontFamily: 'Inter', fontSize: 9, fontWeight: '600', fill: SECONDARY_LABEL, letterSpacing: 1.2 });
}
