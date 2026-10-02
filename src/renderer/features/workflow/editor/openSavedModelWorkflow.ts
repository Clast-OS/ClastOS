import { useWorkflowStore } from '../store'
import type { SavedModelSummary } from './modelLibrary'

interface OpenSavedModelOptions {
  openPlotInWorkspace: (plotType: string, options?: { name?: string; config?: Record<string, unknown> }) => void
  setCurrentView: (view: 'workflow') => void
}

/**
 * Open a new workflow canvas prewired for the saved model: a Scope node and a
 * Predict node with the model picked in "Saved model" source. The user picks
 * the prediction wells in the Predict panel and runs.
 */
export function openSavedModelWorkflow(
  model: SavedModelSummary,
  options: OpenSavedModelOptions,
): string {
  const store = useWorkflowStore.getState()
  const workflowId = store.createWorkflow(`${model.name} prediction`)
  const scopeId = store.addNode(workflowId, 'scope', { x: 80, y: 120 })
  const predictId = store.addNode(workflowId, 'ml_predict', { x: 380, y: 120 }, {
    modelSource: 'saved',
    savedModelId: model.model_id,
  })
  store.addEdge(workflowId, {
    sourceNodeId: scopeId,
    sourcePortId: 'scope',
    targetNodeId: predictId,
    targetPortId: 'scope',
  })
  store.setActiveWorkflow(workflowId)
  options.setCurrentView('workflow')
  options.openPlotInWorkspace('workflow', {
    name: `${model.name} prediction`,
    config: { workflowId },
  })
  return workflowId
}
