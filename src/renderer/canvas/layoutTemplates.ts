import type { TrackHeaderTemplate } from './models';

export type CanvasLayoutTemplateId =
    | 'empty'
    | 'auto_layout'
    | 'triple_combo'
    | 'resistivity_study'
    | 'sonic_qc';

export interface CurveSelector {
    mnemonics?: string[];
    quantityTypes?: string[];
}

export interface TrackTemplateDefinition {
    label: string;
    headerTemplate?: TrackHeaderTemplate;
    selectors: CurveSelector[];
}

export interface PanelTemplateDefinition {
    name: string;
    tracks: TrackTemplateDefinition[];
}

export interface CanvasLayoutTemplateDefinition {
    id: CanvasLayoutTemplateId;
    label: string;
    description: string;
    requiresWell: boolean;
    panels: PanelTemplateDefinition[];
}

export const CANVAS_LAYOUT_TEMPLATES: Record<CanvasLayoutTemplateId, CanvasLayoutTemplateDefinition> = {
    empty: {
        id: 'empty',
        label: 'Empty Canvas',
        description: 'Start from a blank canvas',
        requiresWell: false,
        panels: [],
    },
    auto_layout: {
        id: 'auto_layout',
        label: 'Auto Layout',
        description: 'Use backend-recommended panel layout',
        requiresWell: true,
        panels: [],
    },
    triple_combo: {
        id: 'triple_combo',
        label: 'Triple Combo',
        description: 'GR, density/neutron, resistivity, sonic, caliper',
        requiresWell: true,
        panels: [
            {
                name: 'Gamma Ray',
                tracks: [
                    {
                        label: 'Gamma Ray',
                        selectors: [
                            {
                                mnemonics: ['GR', 'GRC', 'GRD', 'CGR', 'SGR'],
                                quantityTypes: ['gamma_ray', 'computed_gamma_ray'],
                            },
                        ],
                    },
                ],
            },
            {
                name: 'Density / Neutron',
                tracks: [
                    {
                        label: 'Density / Neutron',
                        selectors: [
                            {
                                mnemonics: ['RHOB', 'RHOZ', 'DEN', 'ZDEN'],
                                quantityTypes: ['bulk_density'],
                            },
                            {
                                mnemonics: ['NPHI', 'NEU', 'TNPH', 'PHIN'],
                                quantityTypes: ['neutron_porosity'],
                            },
                        ],
                    },
                ],
            },
            {
                name: 'Resistivity',
                tracks: [
                    {
                        label: 'Resistivity',
                        headerTemplate: 'compact',
                        selectors: [
                            {
                                mnemonics: ['RDEP', 'RT', 'LLD', 'ILD', 'AT90'],
                                quantityTypes: ['deep_resistivity', 'true_resistivity'],
                            },
                            {
                                mnemonics: ['RMED', 'ILM', 'LLS', 'AT60'],
                                quantityTypes: ['medium_resistivity'],
                            },
                            {
                                mnemonics: ['RSHA', 'SFL', 'AT30'],
                                quantityTypes: ['shallow_resistivity'],
                            },
                        ],
                    },
                ],
            },
            {
                name: 'Sonic',
                tracks: [
                    {
                        label: 'Sonic',
                        selectors: [
                            {
                                mnemonics: ['AC', 'DT', 'DTC', 'DTCO'],
                                quantityTypes: ['compressional_slowness'],
                            },
                            {
                                mnemonics: ['DTS', 'DTSM'],
                                quantityTypes: ['shear_slowness'],
                            },
                        ],
                    },
                ],
            },
            {
                name: 'Caliper',
                tracks: [
                    {
                        label: 'Caliper',
                        selectors: [
                            {
                                mnemonics: ['CALI', 'CAL', 'C1', 'C2'],
                                quantityTypes: ['caliper', 'bit_size'],
                            },
                        ],
                    },
                ],
            },
        ],
    },
    resistivity_study: {
        id: 'resistivity_study',
        label: 'Resistivity Study',
        description: 'Overlay deep-medium-shallow resistivity curves',
        requiresWell: true,
        panels: [
            {
                name: 'Resistivity Study',
                tracks: [
                    {
                        label: 'Resistivity',
                        headerTemplate: 'compact',
                        selectors: [
                            {
                                mnemonics: ['RDEP', 'RT', 'LLD', 'ILD', 'AT90'],
                                quantityTypes: ['deep_resistivity', 'true_resistivity'],
                            },
                            {
                                mnemonics: ['RMED', 'ILM', 'LLS', 'AT60'],
                                quantityTypes: ['medium_resistivity'],
                            },
                            {
                                mnemonics: ['RSHA', 'SFL', 'AT30'],
                                quantityTypes: ['shallow_resistivity'],
                            },
                            {
                                mnemonics: ['MSFL', 'RXOZ'],
                                quantityTypes: ['microspherical_resistivity', 'flushed_zone_resistivity'],
                            },
                        ],
                    },
                ],
            },
        ],
    },
    sonic_qc: {
        id: 'sonic_qc',
        label: 'Sonic QC',
        description: 'Sonic and density/neutron quality control layout',
        requiresWell: true,
        panels: [
            {
                name: 'Sonic QC',
                tracks: [
                    {
                        label: 'Sonic',
                        selectors: [
                            {
                                mnemonics: ['AC', 'DT', 'DTC', 'DTCO'],
                                quantityTypes: ['compressional_slowness'],
                            },
                            {
                                mnemonics: ['DTS', 'DTSM'],
                                quantityTypes: ['shear_slowness'],
                            },
                        ],
                    },
                    {
                        label: 'Density / Neutron',
                        selectors: [
                            {
                                mnemonics: ['RHOB', 'RHOZ', 'DEN', 'ZDEN'],
                                quantityTypes: ['bulk_density'],
                            },
                            {
                                mnemonics: ['NPHI', 'NEU', 'TNPH', 'PHIN'],
                                quantityTypes: ['neutron_porosity'],
                            },
                        ],
                    },
                ],
            },
        ],
    },
};

