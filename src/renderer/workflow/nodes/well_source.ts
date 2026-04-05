import { Database } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const WellSourceNode: WorkflowNodeRegistration = {
  type: 'well_source',
  displayName: 'Well Source',
  description: 'Provides a well handle to downstream nodes',
  icon: Database,
  category: 'Source',
  color: '#10B981',
  inputs: [],
  outputs: [
    { id: 'well', name: 'Well', type: 'well', required: true, multiple: false },
  ],
  defaultConfig: {},
}
