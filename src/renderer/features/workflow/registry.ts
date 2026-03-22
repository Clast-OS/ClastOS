/// <reference types="vite/client" />
import { NodeDefinition } from './types';


// Auto-discover all node definitions recursively
const nodeModules = import.meta.glob('./nodes/**/*.ts', { eager: true });

export const getNodeRegistry = (): Record<string, NodeDefinition> => {
    const registry: Record<string, NodeDefinition> = {};
    for (const path in nodeModules) {
        const module = nodeModules[path] as any;
        if (module.NODE_DEFINITION) {
            const def: NodeDefinition = module.NODE_DEFINITION;
            registry[def.id] = def;
        }
    }
    return registry;
};
