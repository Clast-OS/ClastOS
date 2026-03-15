import { NodeDefinition } from '../../types';

export const NODE_DEFINITION: NodeDefinition = {
    id: 'qc_null_scanner',
    name: 'Null Scanner',
    category: 'qc',
    description: 'Scans and flags null values.',
    inputs: [{ name: 'dataset', type: 'dataset' }],
    outputs: [{ name: 'qc_dataset', type: 'dataset' }]
};
