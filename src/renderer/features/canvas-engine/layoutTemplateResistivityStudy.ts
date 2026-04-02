import type { CanvasLayoutTemplateDefinition } from './layoutTemplateTypes';

export const resistivityStudyTemplate: CanvasLayoutTemplateDefinition = {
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
};
