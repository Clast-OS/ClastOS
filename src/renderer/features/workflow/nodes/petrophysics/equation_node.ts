import { NodeDefinition } from '../../types';

export const NODE_DEFINITION: NodeDefinition = {
    id: 'petro_equation',
    name: 'Equation Solver',
    category: 'petrophysics',
    description: 'Solves a petrophysical equation.',
    inputs: [{ name: 'in_curves', type: 'curve[]' }],
    outputs: [{ name: 'out_curve', type: 'curve' }]
};
