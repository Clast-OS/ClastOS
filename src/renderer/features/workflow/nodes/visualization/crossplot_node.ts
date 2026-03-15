import { NodeDefinition } from '../../types';

export const NODE_DEFINITION: NodeDefinition = {
    id: 'viz_crossplot',
    name: 'Crossplot Viewer',
    category: 'visualization',
    description: 'Visualizes data in a crossplot.',
    inputs: [{ name: 'data', type: 'dataset' }],
    outputs: []
};
