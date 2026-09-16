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

/** Parse `#RRGGBB` / `#RGB` to a Pixi hex number. Falls back to gray. */
export function parseHexColor(color: string, fallback = 0x6b7280): number {
  const hex = color.trim().replace(/^#/, '');
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return parseInt(full, 16);
}

const MAJOR_STEPS = [1, 2, 5, 10, 25, 50, 100, 200, 500, 1000];

/** Pick a depth-label interval so majors sit >= minSpacingPx apart. */
export function pickDepthInterval(pixelsPerUnit: number, minSpacingPx = 120): number {
  if (!(pixelsPerUnit > 0)) return 100;
  for (const step of MAJOR_STEPS) {
    if (step * pixelsPerUnit >= minSpacingPx) return step;
  }
  return MAJOR_STEPS[MAJOR_STEPS.length - 1];
}
