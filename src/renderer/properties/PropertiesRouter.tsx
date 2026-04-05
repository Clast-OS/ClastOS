import type { PropertiesContext } from './types'
import CanvasPropertiesPanel from './panels/CanvasPropertiesPanel'
import ProjectInspectorPanel from './panels/ProjectInspectorPanel'
import PlaceholderProperties from './panels/PlaceholderProperties'
import WorkflowProperties from '../plots/workflow/WorkflowProperties'

const noop = () => {}

export function PropertiesRouter({ context }: { context: PropertiesContext }) {
  if (!context) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select any item to see its properties.
      </div>
    )
  }

  switch (context.type) {
    case 'curve':
    case 'shading':
    case 'track':
      return <CanvasPropertiesPanel context={context} />
    case 'well':
    case 'dataset':
    case 'db_curve':
      return <ProjectInspectorPanel context={context} />
    case 'workflow_node':
      return <WorkflowProperties documentId="" config={{}} onConfigChange={noop} />
    default:
      return <PlaceholderProperties context={context} />
  }
}
