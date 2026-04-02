import type { CanvasLayoutTemplateDefinition } from './layoutTemplateTypes';

export const tripleComboTemplateGR: CanvasLayoutTemplateDefinition = {
    id: 'triple_combo_gr',
    label: 'Triple Combo — GR',
    description: 'Gamma Ray panel only',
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
    ],
};
