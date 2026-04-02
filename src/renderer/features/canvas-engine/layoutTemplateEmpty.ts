import type { CanvasLayoutTemplateDefinition } from './layoutTemplateTypes';

export const emptyTemplate: CanvasLayoutTemplateDefinition = {
    id: 'empty',
    label: 'Empty Canvas',
    description: 'Start from a blank canvas',
    requiresWell: false,
    panels: [],
};
