export interface NodeInput {
    name: string;
    type: string;
}

export interface NodeOutput {
    name: string;
    type: string;
}

export interface NodeDefinition {
    id: string;
    name: string;
    category: 'source' | 'qc' | 'petrophysics' | 'ml' | 'visualization' | 'output';
    description: string;
    inputs: NodeInput[];
    outputs: NodeOutput[];
}
