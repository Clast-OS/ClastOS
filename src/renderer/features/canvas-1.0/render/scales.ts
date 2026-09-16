/**
 * Pure projection math for Canvas_1.0. No Pixi, no DOM — unit tested.
 * Semantics mirror the old engine (valueToPixel behavior) so tracks look
 * identical: linear normalize, log10 with safe floor, optional reversal.
 */

export type ScaleType = 'linear' | 'log';

const LOG_SAFE_MIN = 1e-10;

function clamp01(v: number): number {
  if (Number.isNaN(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/** Map a curve value to a 0..width pixel offset. */
export function projectValueToX(
  value: number,
  scaleMin: number,
  scaleMax: number,
  width: number,
  scaleType: ScaleType,
  reversed: boolean,
): number {
  let n: number;
  if (scaleType === 'log') {
    const safeMin = Math.max(scaleMin, LOG_SAFE_MIN);
    const safeMax = Math.max(scaleMax, safeMin * 10);
    const safeValue = Math.min(Math.max(value, safeMin), safeMax);
    n = (Math.log10(safeValue) - Math.log10(safeMin)) / (Math.log10(safeMax) - Math.log10(safeMin));
  } else if (scaleMax === scaleMin) {
    n = 0.5;
  } else {
    n = (value - scaleMin) / (scaleMax - scaleMin);
  }
  if (reversed) n = 1 - n;
  return clamp01(n) * width;
}

/** Map a depth to a pixel Y below the header. */
export function projectDepthToY(
  depth: number,
  depthFrom: number,
  depthTo: number,
  plotHeight: number,
): number {
  if (depthTo === depthFrom || plotHeight <= 0) return 0;
  return clamp01((depth - depthFrom) / (depthTo - depthFrom)) * plotHeight;
}

/** Parse `#RRGGBB` / `#RGB` / `rgb()` / `var(--x)` to a Pixi hex number. */
export function parseHexColor(color: string, fallback = 0x6b7280): number {
  const candidate = (color ?? '').trim();
  const resolved = candidate.startsWith('var(')
    ? (typeof document === 'undefined'
      ? ''
      : (candidate.match(/^var\((--[^),]+)(?:,[^)]+)?\)$/)?.[1]
        ? getComputedStyle(document.documentElement).getPropertyValue(
          candidate.match(/^var\((--[^),]+)(?:,[^)]+)?\)$/)![1],
        ).trim()
        : ''))
    : candidate;
  const hexMatch = resolved.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    const hex = hexMatch[1];
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    return parseInt(full, 16);
  }
  const rgbMatch = resolved.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1] ?? '0', 10);
    const g = parseInt(rgbMatch[2] ?? '0', 10);
    const b = parseInt(rgbMatch[3] ?? '0', 10);
    if (r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255) return (r << 16) + (g << 8) + b;
  }
  return fallback;
}

/** Legacy depth-tick ladder (feet). */
export const DEPTH_LADDER_FT = [1, 2, 5, 10, 25, 50, 100, 200, 500, 1000];
/** Legacy depth-tick ladder (meters; 20 replaces 25). */
export const DEPTH_LADDER_M = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** Smallest standard interval whose ticks sit ≥ minSpacingPx apart (legacy rule). */
export function chooseDepthInterval(
  pixelsPerUnit: number,
  unitSystem: 'ft' | 'm' | null,
  minSpacingPx = 120,
): number {
  const ladder = unitSystem === 'm' ? DEPTH_LADDER_M : DEPTH_LADDER_FT;
  const minInterval = minSpacingPx / Math.max(pixelsPerUnit, 0.0001);
  return ladder.find((i) => i >= minInterval) ?? ladder[ladder.length - 1] ?? 1000;
}

/** Classic horizontal grid interval (well-log standard decades). */
export function resolveGridInterval(pixelsPerUnit: number): number {
  if (pixelsPerUnit > 10) return 1;
  if (pixelsPerUnit > 1) return 10;
  if (pixelsPerUnit > 0.1) return 100;
  return 1000;
}

/** Number formatting for header min/max labels (legacy formatScaleValue). */
export function formatScaleValue(value: number): string {
  if (!Number.isFinite(value)) return '-';
  if (Math.abs(value) >= 100) return value.toFixed(0);
  if (Math.abs(value) >= 10) return value.toFixed(1);
  return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

/** Number formatting for the live cursor value (legacy formatLiveValue). */
export function formatLiveValue(value: number): string {
  if (!Number.isFinite(value)) return '-';
  if (Math.abs(value) >= 100) return value.toFixed(1);
  return value.toFixed(2);
}

/** Luminance-based bright test used for readable shading labels. */
export function isBrightColor(color: number): boolean {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.6;
}

/** Dark text on bright fills, light otherwise (legacy readableTextColor). */
export function readableTextColor(color: number): number {
  return isBrightColor(color) ? 0x0f172a : 0xe2e8f0;
}

const MAJOR_STEPS = DEPTH_LADDER_FT;

/** Pick a depth-label interval so majors sit >= minSpacingPx apart. */
export function pickDepthInterval(pixelsPerUnit: number, minSpacingPx = 120): number {
  if (!(pixelsPerUnit > 0)) return 100;
  for (const step of MAJOR_STEPS) {
    if (step * pixelsPerUnit >= minSpacingPx) return step;
  }
  return MAJOR_STEPS[MAJOR_STEPS.length - 1] ?? 1000;
}
