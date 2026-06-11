import './userNodeWorkflowPropertiesTestSupport'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Well } from '../../../project-browser/types'
import type { OutputConfig } from '../types'
import { useWorkflowStore } from '../../store'
import { UserNodeWorkflowProperties } from './UserNodeWorkflowProperties'

const outputConfig: OutputConfig = { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' }

function BoundUserNodeWorkflowProperties(args: { workflowId: string; nodeId: string; type: string; wells: Well[]; fallbackConfig?: Record<string, unknown> }) {
  const node = useWorkflowStore((state) => state.getNode(args.workflowId, args.nodeId))
  return <UserNodeWorkflowProperties workflowId={args.workflowId} nodeId={args.nodeId} type={args.type} config={{ ...(node?.config ?? {}), ...(args.fallbackConfig ?? {}) }} outputConfig={node?.outputConfig ?? outputConfig} wells={args.wells} onChangeOutput={() => {}} />
}

export async function renderUserNodeProperties(args: { workflowId: string; nodeId: string; type: string; config?: Record<string, unknown>; wells?: Well[]; flushCount?: number }) {
  Object.defineProperty(window, 'electronAPI', { value: { getBackendPort: async () => 8000 }, configurable: true })
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  await act(async () => {
    root.render(<BoundUserNodeWorkflowProperties workflowId={args.workflowId} nodeId={args.nodeId} type={args.type} wells={args.wells ?? []} fallbackConfig={args.config} />)
    for (let index = 0; index < (args.flushCount ?? 1); index += 1) await Promise.resolve()
  })
  return { host, unmount: () => act(() => root.unmount()) }
}

export function mockCurveFetch(payload: unknown) {
  const fetchMock = globalThis.fetch
  globalThis.fetch = (async () => new Response(JSON.stringify(payload), { status: 200 })) as typeof fetch
  return () => { globalThis.fetch = fetchMock }
}
