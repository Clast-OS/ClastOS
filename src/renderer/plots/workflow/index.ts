import { GitBranch } from 'lucide-react'
import type { PlotRegistration } from '../types'
import WorkflowView from '../../views/WorkflowView'
import WorkflowProperties from './WorkflowProperties'

export const WorkflowPlot: PlotRegistration = {
  type: 'workflow',
  displayName: 'Workflow',
  description: 'Node-based petrophysics pipeline',
  icon: GitBranch,
  menuGroup: 'Analysis',
  component: WorkflowView,
  propertiesComponent: WorkflowProperties,
  defaultConfig: () => ({ workflowId: null }),
  serialize: (config) => JSON.stringify(config),
  deserialize: (data) => JSON.parse(data as string),
  emits: ['depths', 'wells'],
  subscribes: ['depths', 'wells'],
  node: {
    category: 'Source',
    color: 'var(--color-agent)',
    inputs: [],
    outputs: [],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description: 'Node-based petrophysics workflow',
    examples: ['create a Vshale workflow', 'build a Sw calculation pipeline'],
    parseIntent: () => ({}),
    describeState: () => 'Workflow',
  },
}
