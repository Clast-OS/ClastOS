import type { CanvasLayoutTemplateDefinition } from './layoutTemplateTypes';

export const tripleComboTemplateDN: CanvasLayoutTemplateDefinition = {
    id: 'triple_combo_dn',
    label: 'Triple Combo — DN+Resistivity',
    description: 'Density/Neutron and Resistivity panels',
    requiresWell: true,
    panels: [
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
    ],
};
