import { describe, expect, it } from 'vitest';
import { buildPickettSaturationLines, pickettOverlayFromConfig, pickettPorosityScale } from './pickettLines';

describe('Pickett saturation lines', () => {
  it('builds Archie water saturation lines across the resistivity range', () => {
    const lines = buildPickettSaturationLines(
      { enabled: true, rw: 0.1, a: 1, m: 2, n: 2, saturationLines: [1, 0.5, 0] },
      { xMin: 0.1, xMax: 10 },
    );

    expect(lines.map((line) => line.name)).toEqual(['Sw 100%', 'Sw 50%', 'Sw 1%']);
    // Saturation lines draw labeled on Pickett plots (general crossplots
    // never build them: no pickettOverlay means no lines at all).
    expect(lines.map((line) => line.label)).toEqual(['Sw 100%', 'Sw 50%', 'Sw 1%']);
    expect(lines[0]?.points[0]).toEqual({ x: 0.1, y: 1 });    expect(lines[1]?.points[0]?.y).toBeCloseTo(2);
    expect(lines[2]?.points[0]?.y).toBeCloseTo(100);
    const lastPoint = lines[0]?.points[lines[0].points.length - 1];
    expect(lastPoint?.x).toBeCloseTo(10);
  });

  it('normalizes invalid Archie params to Pickett defaults', () => {
    const overlay = pickettOverlayFromConfig({ pickettRw: -1, pickettM: 0, pickettEnabled: true });
    expect(overlay.enabled).toBe(true);
    expect(overlay.rw).toBe(0.1);
    expect(overlay.a).toBe(1);
    expect(overlay.m).toBe(2);
    expect(overlay.n).toBe(2);
  });

  it('scales generated porosity values for percentage porosity units', () => {
    const lines = buildPickettSaturationLines(
      { enabled: true, rw: 0.1, a: 1, m: 2, n: 2, saturationLines: [1, 0.5] },
      { xMin: 0.1, xMax: 10, yUnit: '%' },
    );

    expect(lines[0]?.points[0]).toEqual({ x: 0.1, y: 100 });
    expect(lines[1]?.points[0]?.y).toBeCloseTo(200);
  });

  it('detects porosity percentage data from plotted y ranges when units are ambiguous', () => {
    expect(pickettPorosityScale({ xMin: 0.1, xMax: 10, dataYMax: 35 })).toBe(100);
    expect(pickettPorosityScale({ xMin: 0.1, xMax: 10, dataYMax: 0.35 })).toBe(1);
  });

  it('falls back to default saturation lines when a persisted overlay lacks them', () => {
    const lines = buildPickettSaturationLines(
      { enabled: true, rw: 0.1, a: 1, m: 2, n: 2, saturationLines: undefined as unknown as number[] },
      { xMin: 0.1, xMax: 10 },
    );

    expect(lines.map((line) => line.label)).toEqual(['Sw 100%', 'Sw 80%', 'Sw 60%', 'Sw 40%', 'Sw 20%', 'Sw 1%']);
    expect(lines.every((line) => line.points.length >= 2)).toBe(true);
  });

  it('builds no lines without an enabled overlay, so general crossplots stay clean', () => {
    expect(buildPickettSaturationLines(undefined, { xMin: 0.1, xMax: 10 })).toEqual([]);
    expect(buildPickettSaturationLines({ enabled: false, rw: 0.1, a: 1, m: 2, n: 2, saturationLines: [1] }, { xMin: 0.1, xMax: 10 })).toEqual([]);
  });
});
