import { describe, expect, it } from 'vitest';

import {
  chooseDepthInterval,
  formatLiveValue,
  formatScaleValue,
  isBrightColor,
  parseHexColor,
  pickDepthInterval,
  projectDepthToY,
  projectValueToX,
  readableTextColor,
  resolveGridInterval,
} from './scales';

describe('projectValueToX', () => {
  it('maps linearly across the range', () => {
    expect(projectValueToX(0, 0, 150, 300, 'linear', false)).toBe(0);
    expect(projectValueToX(75, 0, 150, 300, 'linear', false)).toBe(150);
    expect(projectValueToX(150, 0, 150, 300, 'linear', false)).toBe(300);
  });

  it('clamps out-of-range values instead of drawing off-track', () => {
    expect(projectValueToX(-50, 0, 150, 300, 'linear', false)).toBe(0);
    expect(projectValueToX(999, 0, 150, 300, 'linear', false)).toBe(300);
  });

  it('reverses only via the flag (neutron/sonic semantics)', () => {
    // Product Bible storage: NPHI 0.45 to -0.15 reversed puts 0.45 left.
    expect(projectValueToX(0.45, 0.45, -0.15, 200, 'linear', true)).toBe(0);
    expect(projectValueToX(-0.15, 0.45, -0.15, 200, 'linear', true)).toBe(200);
    // Mathematical storage renders identically: limits are an unordered range.
    expect(projectValueToX(0.45, -0.15, 0.45, 200, 'linear', true)).toBe(0);
    expect(projectValueToX(-0.15, -0.15, 0.45, 200, 'linear', true)).toBe(200);
    // Without the flag the smaller value sits left.
    expect(projectValueToX(-0.15, 0.45, -0.15, 200, 'linear', false)).toBe(0);
    // Sonic DT 140 to 40 reversed puts 140 left.
    expect(projectValueToX(140, 140, 40, 200, 'linear', true)).toBe(0);
    expect(projectValueToX(40, 140, 40, 200, 'linear', true)).toBe(200);
  });

  it('scales RHOB across its 1.95-2.95 header limits', () => {
    expect(projectValueToX(1.95, 1.95, 2.95, 200, 'linear', false)).toBe(0);
    expect(projectValueToX(2.45, 1.95, 2.95, 200, 'linear', false)).toBeCloseTo(100, 9);
    expect(projectValueToX(2.95, 1.95, 2.95, 200, 'linear', false)).toBe(200);
    // A toggled Reversed flag mirrors the track and its header edges.
    expect(projectValueToX(1.95, 1.95, 2.95, 200, 'linear', true)).toBe(200);
    expect(projectValueToX(2.95, 1.95, 2.95, 200, 'linear', true)).toBe(0);
  });

  it('maps log decades and clamps non-positive input', () => {
    expect(projectValueToX(0.2, 0.2, 2000, 400, 'log', false)).toBe(0);
    expect(projectValueToX(2000, 0.2, 2000, 400, 'log', false)).toBe(400);
    expect(projectValueToX(0, 0.2, 2000, 400, 'log', false)).toBe(0);
    expect(projectValueToX(-5, 0.2, 2000, 400, 'log', false)).toBe(0);
    // Reversed log mirrors the decades instead of clamping them away.
    expect(projectValueToX(0.2, 0.2, 2000, 400, 'log', true)).toBe(400);
    expect(projectValueToX(2000, 0.2, 2000, 400, 'log', true)).toBe(0);
  });

  it('degenerate equal bounds center instead of dividing by zero', () => {
    expect(projectValueToX(5, 5, 5, 200, 'linear', false)).toBe(100);
  });
});

describe('projectDepthToY', () => {
  it('maps depth span to plot height', () => {
    expect(projectDepthToY(1000, 1000, 2000, 500)).toBe(0);
    expect(projectDepthToY(1500, 1000, 2000, 500)).toBe(250);
    expect(projectDepthToY(2000, 1000, 2000, 500)).toBe(500);
  });

  it('returns 0 for degenerate inputs', () => {
    expect(projectDepthToY(1000, 1000, 1000, 500)).toBe(0);
    expect(projectDepthToY(1000, 1000, 2000, 0)).toBe(0);
  });
});

describe('parseHexColor', () => {
  it('parses 6-digit hex', () => {
    expect(parseHexColor('#EF4444')).toBe(0xef4444);
  });

  it('expands 3-digit hex', () => {
    expect(parseHexColor('#fff')).toBe(0xffffff);
  });

  it('falls back on garbage', () => {
    expect(parseHexColor('not-a-color')).toBe(0x6b7280);
    expect(parseHexColor('')).toBe(0x6b7280);
  });
});

describe('pickDepthInterval', () => {
  it('keeps majors >= 120px apart', () => {
    expect(pickDepthInterval(10)).toBe(25);
    expect(pickDepthInterval(0.5)).toBe(500);
  });

  it('falls back on nonsense input', () => {
    expect(pickDepthInterval(0)).toBe(100);
  });
});

describe('chooseDepthInterval (unit ladder)', () => {
  it('uses the 20-step meter ladder, not 25', () => {
    expect(chooseDepthInterval(5, 'm')).toBe(50); // 120/5=24 → first ≥24 is 50 in m ladder
    expect(chooseDepthInterval(6, 'm')).toBe(20);
    expect(chooseDepthInterval(6, 'ft')).toBe(25);
  });

  it('defaults to the ft ladder', () => {
    expect(chooseDepthInterval(6, null)).toBe(25);
  });
});

describe('resolveGridInterval', () => {
  it('follows the classic decade thresholds', () => {
    expect(resolveGridInterval(11)).toBe(1);
    expect(resolveGridInterval(10)).toBe(10);
    expect(resolveGridInterval(1)).toBe(100);
    expect(resolveGridInterval(0.05)).toBe(1000);
  });
});

describe('formatters', () => {
  it('formatScaleValue matches classic rounding', () => {
    expect(formatScaleValue(150)).toBe('150');
    expect(formatScaleValue(2.95)).toBe('2.95');
    // ≥10 collapses to one decimal via toFixed(1) — classic behavior.
    expect(formatScaleValue(45.25)).toBe('45.3');
    expect(formatScaleValue(NaN)).toBe('-');
  });

  it('formatLiveValue keeps one more decimal than scale values', () => {
    expect(formatLiveValue(87.456)).toBe('87.46');
    expect(formatLiveValue(1234.5)).toBe('1234.5');
  });
});

describe('readable text', () => {
  it('picks dark text on bright fills', () => {
    expect(readableTextColor(0xf1c40f)).toBe(0x0f172a);
    expect(readableTextColor(0x1e293b)).toBe(0xe2e8f0);
  });

  it('isBrightColor computes luminance', () => {
    expect(isBrightColor(0xffffff)).toBe(true);
    expect(isBrightColor(0x000000)).toBe(false);
  });
});
