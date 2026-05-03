import { FileCode2 } from 'lucide-react'
import type { PlotRegistration } from '../types'
import { UserNodesSection } from '../../features/user-nodes/UserNodesSection'
import { UserNodeMetadataProperties } from '../../features/user-nodes/UserNodeMetadataProperties'

function UserNodesPane() {
  return (
    <div className="h-full overflow-y-auto bg-base p-4">
      <div className="mx-auto max-w-5xl">
        <UserNodesSection />
      </div>
    </div>
  )
}

export const UserNodesPlot: PlotRegistration = {
  type: 'user_nodes',
  displayName: 'User Nodes',
  description: 'Create and edit user-authored Python nodes.',
  icon: FileCode2,
  menuGroup: 'Analysis',
  component: UserNodesPane,
  propertiesComponent: UserNodeMetadataProperties,
  defaultConfig: () => ({}),
  serialize: (config) => JSON.stringify(config),
  deserialize: (data) => JSON.parse(data as string),
  emits: [],
  subscribes: [],
  node: {
    category: 'Source',
    color: 'var(--color-info)',
    inputs: [],
    outputs: [],
    defaultCanvasTemplate: null,
    execute: async () => ({}),
    validate: () => ({ valid: true, errors: [] }),
  },
  agent: {
    description: 'User node creation editor.',
    examples: ['create a user node'],
    parseIntent: () => ({}),
    describeState: () => 'User node editor',
  },
}
