import { NodeDefinition } from '../../types';

export const NODE_DEFINITION: NodeDefinition = {
    id: 'source_well',
    name: 'Well Source',
    category: 'source',
    description: 'Loads well data into the workflow.',
    inputs: [],
    outputs: [{ name: 'well_data', type: 'dataset' }]
};
