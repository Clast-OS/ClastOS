import { NodeDefinition } from '../../types';

export const NODE_DEFINITION: NodeDefinition = {
    id: 'ml_trendline',
    name: 'ML Trendline',
    category: 'ml',
    description: 'Applies machine learning to find trendlines.',
    inputs: [{ name: 'training_data', type: 'dataset' }],
    outputs: [{ name: 'model', type: 'model' }]
};
