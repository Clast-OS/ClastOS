/**
 * Layout templates owned by Canvas_1.0. Same 7 ids and mnemonic sets as the
 * classic engine (checklist R-10) so templates produce the same canvases.
 */
export interface CurveSelector {
  mnemonics?: string[];
  quantityTypes?: string[];
}

export interface TrackTemplate {
  label: string;
  headerTemplate?: 'classic' | 'compact';
  selectors: CurveSelector[];
}

export interface PanelTemplate {
  name: string;
  tracks: TrackTemplate[];
}

export interface LayoutTemplateDefinition {
  id: string;
  label: string;
  description: string;
  requiresWell: boolean;
  panels: PanelTemplate[];
}

function track(label: string, selectors: CurveSelector[], headerTemplate?: 'classic' | 'compact'): TrackTemplate {
  return { label, headerTemplate, selectors };
}

function sel(mnemonics: string[], quantityTypes: string[] = []): CurveSelector {
  return { mnemonics, quantityTypes };
}

export const LAYOUT_TEMPLATES: LayoutTemplateDefinition[] = [
  {
    id: 'empty',
    label: 'Empty Canvas',
    description: 'Start from a blank canvas.',
    requiresWell: false,
    panels: [],
  },
  {
    id: 'auto_layout',
    label: 'Auto Layout',
    description: 'Use the backend-recommended panel layout.',
    requiresWell: true,
    panels: [],
  },
  {
    id: 'triple_combo_gr',
    label: 'Triple Combo (GR)',
    description: 'Gamma ray panel.',
    requiresWell: true,
    panels: [
      {
        name: 'Gamma Ray',
        tracks: [track('Gamma Ray', [sel(['GR', 'GRC', 'GRD', 'CGR', 'SGR'], ['gamma_ray', 'computed_gamma_ray'])])],
      },
    ],
  },
  {
    id: 'triple_combo_dn',
    label: 'Triple Combo (D/N)',
    description: 'Density/neutron plus resistivity panels.',
    requiresWell: true,
    panels: [
      {
        name: 'Density/Neutron',
        tracks: [track('Density/Neutron', [sel(['RHOB', 'RHOZ', 'DEN', 'ZDEN'], ['bulk_density']), sel(['NPHI', 'NEU', 'TNPH', 'PHIN'], ['neutron_porosity'])])],
      },
      {
        name: 'Resistivity',
        tracks: [
          track('Resistivity', [sel(['RDEP', 'RT', 'LLD', 'ILD', 'AT90'], ['deep_resistivity', 'true_resistivity'])], 'compact'),
          track('Resistivity Med', [sel(['RMED', 'ILM', 'LLS', 'AT60'], ['medium_resistivity'])], 'compact'),
          track('Resistivity Shallow', [sel(['RSHA', 'SFL', 'AT30'], ['shallow_resistivity'])], 'compact'),
        ],
      },
    ],
  },
  {
    id: 'triple_combo_sonic',
    label: 'Triple Combo (Sonic)',
    description: 'Sonic plus caliper panels.',
    requiresWell: true,
    panels: [
      {
        name: 'Sonic',
        tracks: [track('Sonic', [sel(['AC', 'DT', 'DTC', 'DTCO'], ['compressional_slowness']), sel(['DTS', 'DTSM'], ['shear_slowness'])])],
      },
      {
        name: 'Caliper',
        tracks: [track('Caliper', [sel(['CALI', 'CAL', 'C1', 'C2'], ['caliper', 'bit_size'])])],
      },
    ],
  },
  {
    id: 'resistivity_study',
    label: 'Resistivity Study',
    description: 'Deep, medium, shallow and microspherical resistivity.',
    requiresWell: true,
    panels: [
      {
        name: 'Resistivity Study',
        tracks: [
          track(
            'Resistivity',
            [sel(['RDEP', 'RT', 'LLD', 'ILD', 'AT90'], ['deep_resistivity', 'true_resistivity']), sel(['RMED', 'ILM', 'LLS', 'AT60'], ['medium_resistivity']), sel(['RSHA', 'SFL', 'AT30'], ['shallow_resistivity']), sel(['MSFL', 'RXOZ'], ['microspherical_resistivity', 'flushed_zone_resistivity'])],
            'compact',
          ),
        ],
      },
    ],
  },
  {
    id: 'sonic_qc',
    label: 'Sonic QC',
    description: 'Sonic plus density/neutron panels.',
    requiresWell: true,
    panels: [
      {
        name: 'Sonic QC',
        tracks: [
          track('Sonic', [sel(['AC', 'DT', 'DTC', 'DTCO'], ['compressional_slowness']), sel(['DTS', 'DTSM'], ['shear_slowness'])]),
          track('Density/Neutron', [sel(['RHOB', 'RHOZ', 'DEN', 'ZDEN'], ['bulk_density']), sel(['NPHI', 'NEU', 'TNPH', 'PHIN'], ['neutron_porosity'])]),
        ],
      },
    ],
  },
];

export function getLayoutTemplate(id: string): LayoutTemplateDefinition | null {
  return LAYOUT_TEMPLATES.find((t) => t.id === id) ?? null;
}

export interface CatalogCurve {
  curve_id: string;
  curve_name: string;
  unit: string;
  quantity_type?: string | null;
  depth_from?: number | null;
  depth_to?: number | null;
  display_defaults?: {
    color_hex?: string | null;
    scale_min?: number | null;
    scale_max?: number | null;
    scale_type?: 'linear' | 'log' | null;
    scale_reversed?: boolean | null;
    track_width?: number | null;
  } | null;
}

/** Mnemonic exact match first, then quantity-type fallback. */
export function matchCurveSelector(
  selector: CurveSelector,
  curves: CatalogCurve[],
  usedIds: Set<string>,
): CatalogCurve | null {
  const byMnemonic = (curves ?? []).filter((c) => !usedIds.has(c.curve_id));
  for (const name of selector.mnemonics ?? []) {
    const hit = byMnemonic.find((c) => c.curve_name.trim().toUpperCase() === name);
    if (hit) return hit;
  }
  for (const qty of selector.quantityTypes ?? []) {
    const hit = byMnemonic.find(
      (c) => (c.quantity_type ?? '').trim().toLowerCase() === qty.trim().toLowerCase(),
    );
    if (hit) return hit;
  }
  return null;
}
