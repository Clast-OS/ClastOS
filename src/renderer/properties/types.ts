export type PropertiesContext =
  | { type: 'histogram_document'; documentId: string }
  | { type: 'canvas_document'; canvasId: string }
  | { type: 'track'; canvasId: string; trackId: string }
  | { type: 'curve'; canvasId: string; trackId: string; instanceId: string }
  | { type: 'shading'; canvasId: string; trackId: string; instanceId: string }
  | { type: 'crossplot_chart'; chartId: string }
  | { type: 'crossplot_dataset'; chartId: string; datasetId: string }
  | { type: 'crossplot_filter'; chartId: string; filterId: string }
  | { type: 'crossplot_trendline'; chartId: string; trendlineId: string }
  | { type: 'workflow_node'; workflowId: string; nodeId: string }
  | { type: 'user_nodes' }
  | { type: 'well'; wellId: string }
  | { type: 'dataset'; datasetId: string }
  | { type: 'db_curve'; curveId: string }
  | { type: 'formation_top'; curveId: string; depth: number }
  | { type: 'canvas_doc_tree'; canvasId: string }
  | { type: 'project'; projectId: string }
  | null
