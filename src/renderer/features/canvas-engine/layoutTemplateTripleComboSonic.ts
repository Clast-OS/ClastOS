import type { CanvasLayoutTemplateDefinition } from './layoutTemplateTypes';

export const tripleComboTemplateSonic: CanvasLayoutTemplateDefinition = {
    id: 'triple_combo_sonic',
    label: 'Triple Combo — Sonic+Caliper',
    description: 'Sonic and Caliper panels',
    requiresWell: true,
    panels: [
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
};
