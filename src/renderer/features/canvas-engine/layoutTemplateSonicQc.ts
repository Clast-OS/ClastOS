import type { CanvasLayoutTemplateDefinition } from './layoutTemplateTypes';

export const sonicQcTemplate: CanvasLayoutTemplateDefinition = {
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
};
