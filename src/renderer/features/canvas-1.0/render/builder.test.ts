import { describe, expect, it } from 'vitest';

import { buildAutoLayoutCanvas, buildTemplateCanvas, catalogToCurve } from './builder';
import type { CatalogCurveResponse } from '../api';
import { getLayoutTemplate, LAYOUT_TEMPLATES, matchCurveSelector } from './templates';

function meta(overrides: Partial<CatalogCurveResponse> & { curve_id: string; curve_name: string }): CatalogCurveResponse {
  return { unit: 'v/v', ...overrides };
}

describe('layout templates', () => {
  it('ships all 7 template ids', () => {
    expect(LAYOUT_TEMPLATES.map((t) => t.id).sort()).toEqual(
      ['auto_layout', 'empty', 'resistivity_study', 'sonic_qc', 'triple_combo_dn', 'triple_combo_gr', 'triple_combo_sonic'].sort(),
    );
  });

  it('matches mnemonic first, quantity second, honoring used ids', () => {
    const catalog = [
      meta({ curve_id: 'a', curve_name: 'GR', quantity_type: 'gamma_ray' }),
      meta({ curve_id: 'b', curve_name: 'XXX', quantity_type: 'gamma_ray' }),
    ];
    expect(matchCurveSelector({ mnemonics: ['GR'] }, catalog, new Set())?.curve_id).toBe('a');
    expect(matchCurveSelector({ quantityTypes: ['gamma_ray'] }, catalog, new Set(['a']))?.curve_id).toBe('b');
    expect(matchCurveSelector({ mnemonics: ['NOPE'] }, catalog, new Set()) ?? null).toBeNull();
  });
});

describe('catalogToCurve', () => {
  it('prefers backend display defaults, falls back to preset', () => {
    const withDefaults = catalogToCurve(
      meta({ curve_id: 'a', curve_name: 'GR', display_defaults: { color_hex: '#123456', scale_min: 1, scale_max: 2, scale_type: 'linear', scale_reversed: false } }),
      'w1',
      'Well 1',
    );
    expect(withDefaults.color).toBe('#123456');
    const fallback = catalogToCurve(meta({ curve_id: 'b', curve_name: 'GR' }), 'w1', 'Well 1');
    expect(fallback.color).toBe('#10B981');
    expect(fallback.scaleMax).toBe(150);
  });
});

describe('buildAutoLayoutCanvas', () => {
  it('dedups curves and skips empty panels', () => {
    const m = meta({ curve_id: 'a', curve_name: 'GR' });
    const doc = buildAutoLayoutCanvas(
      'W - Auto Layout',
      { panels: [{ panel_name: 'P', tracks: [m, m] }] },
      0,
      100,
      'w',
      'W',
    );
    expect(doc.panels).toHaveLength(1);
    expect(doc.panels[0]?.tracks[0]?.curves).toHaveLength(1);
    expect(doc.masterViewport).toEqual({ depthFrom: 0, depthTo: 100 });
  });
});

describe('buildTemplateCanvas', () => {
  it('fills triple-combo GR from catalog and drops empty tracks', () => {
    const template = getLayoutTemplate('triple_combo_gr');
    expect(template).not.toBeNull();
    if (!template) return;
    const doc = buildTemplateCanvas(
      template,
      'w',
      'W',
      [meta({ curve_id: 'a', curve_name: 'GR' })],
      0,
      100,
    );
    expect(doc.name).toBe('W - Triple Combo (GR)');
    expect(doc.panels[0]?.tracks).toHaveLength(1);
  });
});
