import { BackendRequestError, fetchBackendJson } from '../../../lib/backendClient'

export interface SavedModelSummary {
  model_id: string
  name: string
  algorithm: string
  target: string
  summary_json: Record<string, unknown> | null
  created_at: string | null
  updated_at: string | null
}

export interface SavedModelDocument extends SavedModelSummary {
  project_id: string
  model_json: Record<string, unknown>
}

const LIST_ROUTE_UNAVAILABLE = 'The running backend does not support saved models yet. Restart the app on the latest build and try again.'
const isRouteMissing = (error: unknown) =>
  error instanceof BackendRequestError && error.status === 404 && error.message === 'Not Found'
const asErrorWithCause = (message: string, cause: unknown) => {
  const error = new Error(message) as Error & { cause?: unknown }
  error.cause = cause
  return error
}

export async function fetchSavedModels(): Promise<SavedModelSummary[]> {
  try {
    return await fetchBackendJson<SavedModelSummary[]>('/workflow/models')
  } catch (error) {
    if (isRouteMissing(error)) throw asErrorWithCause(LIST_ROUTE_UNAVAILABLE, error)
    throw error
  }
}

export async function saveSavedModel(input: {
  model_id: string
  name: string
  model_json: Record<string, unknown>
  summary_json?: Record<string, unknown> | null
}): Promise<SavedModelDocument> {
  try {
    return await fetchBackendJson<SavedModelDocument>(`/workflow/models/${input.model_id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  } catch (error) {
    if (isRouteMissing(error)) throw asErrorWithCause(LIST_ROUTE_UNAVAILABLE, error)
    throw error
  }
}

export async function deleteSavedModel(modelId: string): Promise<void> {
  await fetchBackendJson(`/workflow/models/${modelId}`, { method: 'DELETE' })
}
