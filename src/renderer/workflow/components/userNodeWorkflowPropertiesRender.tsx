import './userNodeWorkflowPropertiesTestSupport'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Well } from '../../features/project-browser/types'
import type { OutputConfig } from '../types'
import { useWorkflowStore } from '../../stores/workflowStore'
import { UserNodeWorkflowProperties } from './UserNodeWorkflowProperties'

const outputConfig: OutputConfig = { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }

export function currentNodeConfig(workflowId: string, nodeId: string) {
  return useWorkflowStore.getState().getNode(workflowId, nodeId)?.config ?? {}
}

export async function renderUserNodeProperties(args: { workflowId: string; nodeId: string; type: string; config?: Record<string, unknown>; wells?: Well[]; flushCount?: number }) {
  Object.defineProperty(window, 'electronAPI', { value: { getBackendPort: async () => 8000 }, configurable: true })
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  await act(async () => {
    root.render(<UserNodeWorkflowProperties workflowId={args.workflowId} nodeId={args.nodeId} type={args.type} config={args.config ?? currentNodeConfig(args.workflowId, args.nodeId)} outputConfig={outputConfig} wells={args.wells ?? []} onChangeOutput={() => {}} />)
    for (let index = 0; index < (args.flushCount ?? 1); index += 1) await Promise.resolve()
  })
  return { host, unmount: () => act(() => root.unmount()) }
}

export function mockCurveFetch(payload: unknown) {
  const fetchMock = globalThis.fetch
  globalThis.fetch = (async () => new Response(JSON.stringify(payload), { status: 200 })) as typeof fetch
  return () => { globalThis.fetch = fetchMock }
}
