import { BackendRequestError, fetchBackendJson } from '../../../lib/backendClient'
import type { Workflow } from './types'

interface WorkflowSummary {
  workflow_id: string
  name: string
  status: string
  created_at?: string | null
}

interface WorkflowDocument extends WorkflowSummary {
  project_id: string
  scope: string
  workflow_json: Workflow
}

const SAVE_ROUTE_UNAVAILABLE = 'The running backend does not support workflow saving yet. Restart the app on the latest build and try again.'
const OPEN_ROUTE_UNAVAILABLE = 'The running backend does not support saved workflows yet. Restart the app on the latest build and try again.'
const isRouteMissing = (error: unknown) =>
  error instanceof BackendRequestError && error.status === 404 && error.message === 'Not Found'
const asErrorWithCause = (message: string, cause: unknown) => {
  const error = new Error(message) as Error & { cause?: unknown }
  error.cause = cause
  return error
}

export async function fetchSavedWorkflow(workflowId: string): Promise<Workflow> {
  try {
    const record = await fetchBackendJson<WorkflowDocument>(`/workflow/instances/${workflowId}`)
    return record.workflow_json
  } catch (error) {
    if (isRouteMissing(error)) throw asErrorWithCause(OPEN_ROUTE_UNAVAILABLE, error)
    throw error
  }
}

export async function saveWorkflowDocument(workflow: Workflow): Promise<WorkflowDocument> {
  try {
    return await fetchBackendJson<WorkflowDocument>(`/workflow/instances/${workflow.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        workflow_id: workflow.id,
        name: workflow.name,
        workflow_json: workflow,
      }),
    })
  } catch (error) {
    if (isRouteMissing(error)) throw asErrorWithCause(SAVE_ROUTE_UNAVAILABLE, error)
    throw error
  }
}
