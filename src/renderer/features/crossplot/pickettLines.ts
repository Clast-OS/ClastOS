import type { MineralLine } from './types/data';
import type { PickettOverlayConfig } from './types/chart';

const MIN_DISPLAY_PICKETT_SATURATION = 0.01;
export const DEFAULT_PICKETT_SATURATION_LINES = [1, 0.8, 0.6, 0.4, 0.2, MIN_DISPLAY_PICKETT_SATURATION];
const PICKETT_LINE_COLORS = ['#38BDF8', '#10B981', '#F59E0B', '#F97316', '#EF4444', '#F8FAFC'];
const DEFAULT_PICKETT_OVERLAY: PickettOverlayConfig = {
  enabled: true,
  rw: 0.1,
  a: 1,
  m: 2,
  n: 2,
  saturationLines: DEFAULT_PICKETT_SATURATION_LINES,
};

export interface PickettLineRange {
  xMin: number;
  xMax: number;
  yMin?: number | null;
  yMax?: number | null;
  dataYMin?: number | null;
  dataYMax?: number | null;
  yUnit?: string | null;
}

export function pickettOverlayFromConfig(config: Record<string, unknown>): PickettOverlayConfig {
  return {
    enabled: config.pickettEnabled !== false,
    rw: positiveNumber(config.pickettRw, DEFAULT_PICKETT_OVERLAY.rw),
    a: positiveNumber(config.pickettA, DEFAULT_PICKETT_OVERLAY.a),
    m: positiveNumber(config.pickettM, DEFAULT_PICKETT_OVERLAY.m),
    n: positiveNumber(config.pickettN, DEFAULT_PICKETT_OVERLAY.n),
    saturationLines: DEFAULT_PICKETT_SATURATION_LINES,
  };
}

export function buildPickettSaturationLines(
  overlay: PickettOverlayConfig | null | undefined,
  range: PickettLineRange,
): MineralLine[] {
  if (!overlay?.enabled || overlay.rw <= 0 || overlay.a <= 0 || overlay.m <= 0 || overlay.n <= 0) return [];
  const xMin = Math.max(Math.min(range.xMin, range.xMax), 1e-6);
  const xMax = Math.max(Math.max(range.xMin, range.xMax), xMin * 1.01);
  const porosityScale = pickettPorosityScale(range);
  // saturationLines predates some persisted overlays: fall back to defaults
  // rather than crashing the render mid-frame (which would also kill the
  // histograms drawn right after the Pickett lines).
  const configured = overlay.saturationLines ?? DEFAULT_PICKETT_SATURATION_LINES;
  return normalizedSaturationLines(configured)
    .map((sw, index) => ({
      name: pickettLineLabel(sw),
      color: PICKETT_LINE_COLORS[index % PICKETT_LINE_COLORS.length],
      label: pickettLineLabel(sw),
      labelAt: 0.72,
      points: buildLinePoints(overlay, sw, xMin, xMax, porosityScale),
    }))
    .filter((line) => line.points.length >= 2);
}

function normalizedSaturationLines(lines: number[]) {
  const normalized = lines
    .map((sw) => sw === 0 ? MIN_DISPLAY_PICKETT_SATURATION : sw)
    .filter((sw) => Number.isFinite(sw) && sw > 0 && sw <= 1);
  return Array.from(new Set(normalized));
}

export function pickettPorosityScale(range: PickettLineRange) {
  const unitScale = porosityScaleFromUnit(range.yUnit);
  if (unitScale) return unitScale;
  let maxMagnitude = 0;
  for (const value of [range.yMin, range.yMax, range.dataYMin, range.dataYMax]) {
    if (isFiniteNumber(value)) maxMagnitude = Math.max(maxMagnitude, Math.abs(value));
  }
  return maxMagnitude > 1.5 ? 100 : 1;
}

function pickettLineLabel(sw: number) {
  return `Sw ${Math.round(sw * 100)}%`;
}

function buildLinePoints(overlay: PickettOverlayConfig, sw: number, xMin: number, xMax: number, porosityScale: number) {
  return Array.from({ length: 64 }, (_, index) => {
    const t = index / 63;
    const x = logInterpolate(xMin, xMax, t);
    const porosityFraction = Math.pow((overlay.a * overlay.rw) / (x * Math.pow(sw, overlay.n)), 1 / overlay.m);
    const y = porosityFraction * porosityScale;
    return Number.isFinite(y) && y > 0 ? { x, y } : null;
  }).filter((point): point is { x: number; y: number } => Boolean(point));
}

function porosityScaleFromUnit(unit: string | null | undefined) {
  const normalized = unit?.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized.includes('%') || normalized.includes('percent') || normalized === 'pu') return 100;
  if (normalized.includes('fraction') || normalized.includes('frac') || normalized.includes('v/v')) return 1;
  return null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function logInterpolate(min: number, max: number, t: number) {
  const logMin = Math.log10(min);
  const logMax = Math.log10(max);
  return Math.pow(10, logMin + (logMax - logMin) * t);
}

function positiveNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}
