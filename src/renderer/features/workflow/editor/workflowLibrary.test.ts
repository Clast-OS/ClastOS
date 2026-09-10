import { describe, expect, it, vi } from 'vitest'
import { BackendRequestError } from '../../../lib/backendErrors'
import { fetchSavedWorkflow, saveWorkflowDocument } from './workflowLibrary'
import type { Workflow } from './types'

let fetchBackendJsonImpl: () => Promise<unknown> = async () => {
  throw new Error('fetchBackendJsonImpl not set')
}

vi.mock('../../../lib/backendClient', () => ({
  BackendRequestError,
  fetchBackendJson: () => fetchBackendJsonImpl(),
}))

const workflow: Workflow = {
  id: 'wf-1',
  name: 'A',
  nodes: [],
  edges: [],
  lastNodeWidthPx: 360,
  globalExecutionMode: 'eager',
  createdAt: 1,
  modifiedAt: 1,
}

async function getMessage(task: Promise<unknown>) {
  try {
    await task
    return ''
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

describe('workflowLibrary', () => {
  it('translates a missing save route into a clear workflow save error', async () => {
    fetchBackendJsonImpl = async () => { throw new BackendRequestError('Not Found', 404) }
    expect(await getMessage(saveWorkflowDocument(workflow))).toBe(
      'The running backend does not support workflow saving yet. Restart the app on the latest build and try again.',
    )
  })

  it('translates a missing load route into a clear saved workflow error', async () => {
    fetchBackendJsonImpl = async () => { throw new BackendRequestError('Not Found', 404) }
    expect(await getMessage(fetchSavedWorkflow('wf-1'))).toBe(
      'The running backend does not support saved workflows yet. Restart the app on the latest build and try again.',
    )
  })
})
