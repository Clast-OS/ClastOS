import { fetchBackendJson } from '../lib/backendClient'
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

export async function fetchSavedWorkflow(workflowId: string): Promise<Workflow> {
  const record = await fetchBackendJson<WorkflowDocument>(`/workflow/instances/${workflowId}`)
  return record.workflow_json
}

export async function saveWorkflowDocument(workflow: Workflow): Promise<WorkflowDocument> {
  return fetchBackendJson<WorkflowDocument>(`/workflow/instances/${workflow.id}`, {
    method: 'PUT',
    body: JSON.stringify({
      workflow_id: workflow.id,
      name: workflow.name,
      workflow_json: workflow,
    }),
  })
}
