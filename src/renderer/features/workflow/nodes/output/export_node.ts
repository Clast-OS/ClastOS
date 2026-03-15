import { NodeDefinition } from '../../types';

export const NODE_DEFINITION: NodeDefinition = {
    id: 'output_export',
    name: 'Data Exporter',
    category: 'output',
    description: 'Exports processed data.',
    inputs: [{ name: 'result', type: 'dataset' }],
    outputs: []
};
