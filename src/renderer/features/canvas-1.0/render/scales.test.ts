import { describe, expect, it } from 'vitest';

import { parseHexColor, pickDepthInterval, projectDepthToY, projectValueToX } from './scales';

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

  it('reverses when requested (neutron/sonic semantics)', () => {
    expect(projectValueToX(0.45, 0.45, -0.15, 200, 'linear', false)).toBe(0);
    expect(projectValueToX(0.45, 0.45, -0.15, 200, 'linear', true)).toBe(200);
  });

  it('maps log decades and clamps non-positive input', () => {
    expect(projectValueToX(0.2, 0.2, 2000, 400, 'log', false)).toBe(0);
    expect(projectValueToX(2000, 0.2, 2000, 400, 'log', false)).toBe(400);
    expect(projectValueToX(0, 0.2, 2000, 400, 'log', false)).toBe(0);
    expect(projectValueToX(-5, 0.2, 2000, 400, 'log', false)).toBe(0);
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
