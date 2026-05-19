import type { PropertiesContext } from '../../../properties/types'

export const getPropertiesTargetId = (context: PropertiesContext): string | null => {
  if (!context) return null
  switch (context.type) {
    case 'workflow_node': return context.nodeId
    case 'curve':
    case 'shading': return context.instanceId
    case 'db_curve': return context.curveId
    case 'dataset':
    case 'crossplot_dataset': return context.datasetId
    case 'well': return context.wellId
    case 'canvas_document':
    case 'canvas_doc_tree':
    case 'track': return context.canvasId
    case 'crossplot_chart':
    case 'crossplot_filter':
    case 'crossplot_trendline': return context.chartId
    case 'project': return context.projectId
    case 'formation_top': return `${context.curveId}:${context.depth}`
    default: return null
  }
}

export const getDatasetId = (context: PropertiesContext): string | null =>
  context && 'datasetId' in context ? context.datasetId : null

export const getWorkflowNodeId = (context: PropertiesContext): string | null =>
  context?.type === 'workflow_node' ? context.nodeId : null

export const getDirectCurveId = (context: PropertiesContext): string | null => {
  if (!context) return null
  if (context.type === 'db_curve' || context.type === 'formation_top') return context.curveId
  return null
}

export const getCanvasCurveInstanceId = (context: PropertiesContext): string | null => {
  if (!context) return null
  if (context.type === 'curve' || context.type === 'shading') return context.instanceId
  return null
}
