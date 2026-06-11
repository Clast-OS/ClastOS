import type { PropertiesContext } from './types'
import CanvasPropertiesPanel from './panels/CanvasPropertiesPanel'
import ProjectInspectorPanel from './panels/ProjectInspectorPanel'
import PlaceholderProperties from './panels/PlaceholderProperties'
import CrossplotProperties from '../features/crossplot/CrossplotProperties'
import HistogramPropertiesPanel from '../features/histogram/components/HistogramPropertiesPanel'
import WorkflowProperties from '../features/workflow/panels/WorkflowProperties'
import WellCanvasProperties from '../features/wellCanvas/WellCanvasProperties'
import { UserNodePropertiesPanel } from '../features/user-nodes/UserNodePropertiesPanel'

export function PropertiesRouter({ context }: { context: PropertiesContext }) {
  if (!context) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select any item to see its properties.
      </div>
    )
  }

  switch (context.type) {
    case 'histogram_document':
      return <HistogramPropertiesPanel documentId={context.documentId} />
    case 'canvas_document':
      return (
        <WellCanvasProperties
          documentId={context.canvasId}
          config={{ canvasId: context.canvasId }}
          onConfigChange={() => {}}
        />
      )
    case 'curve':
    case 'shading':
    case 'track':
      return <CanvasPropertiesPanel context={context} />
    case 'well':
    case 'dataset':
    case 'db_curve':
      return <ProjectInspectorPanel context={context} />
    case 'crossplot_chart':
    case 'crossplot_dataset':
    case 'crossplot_filter':
    case 'crossplot_trendline':
      return <CrossplotProperties documentId={context.chartId} config={{ chartId: context.chartId }} onConfigChange={() => {}} />
    case 'workflow_node':
      return <WorkflowProperties />
    case 'user_nodes':
      return <UserNodePropertiesPanel />
    default:
      return <PlaceholderProperties context={context} />
  }
}
