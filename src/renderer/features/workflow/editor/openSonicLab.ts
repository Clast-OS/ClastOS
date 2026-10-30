import type { WorkspaceState } from '../../../stores/workspaceState'
import { useWorkspaceStore } from '../../../stores/workspaceStore'
import type { SonicMode } from '../../sonic-lab/types'
import type { Workflow, WorkflowNode } from './types'

const SONIC_LAB_TYPE = 'sonic_lab'
const SONIC_LAB_NAME = 'Sonic Processing Lab'
const FORMAT_TYPE = 'acoustic_format'
const STC_TYPE = 'acoustic_stc'

/** Node config keys that feed the lab's STC parameter panel. */
const STC_PARAM_KEYS: Array<[source: string, lab: string]> = [
  ['cohThr', 'cohThr'],
  ['pLo', 'pMin'],
  ['pHi', 'pMax'],
  ['sLo', 'sMin'],
  ['sHi', 'sMax'],
  ['winUs', 'winUs'],
  ['nrsa', 'nrsa'],
  ['nshots', 'nshots'],
]

type SonicLabWorkspaceState = Pick<
  WorkspaceState,
  'workspaces' | 'activeWorkspaceId' | 'createWorkspace' | 'openPlotInWorkspace' | 'focusPlotInWorkspace'
>

type SonicLabWorkspaceStore = { getState: () => SonicLabWorkspaceState }

interface LayoutNodeLike {
  type?: string
  id?: string
  component?: string
  config?: unknown
  children?: LayoutNodeLike[]
}

export interface SonicLabTarget {
  fileId: string | null
  mode: SonicMode
  config: Record<string, unknown>
}

/**
 * Turn an acoustic workflow node into the Sonic Lab config it should open with.
 *
 * The formatter resolves its DLIS at run time from the well in scope, so the
 * lab opens with the file recorded by the last successful format. The STC node
 * inherits that same file, frame, and channel from the formatter wired into its
 * waveform port.
 */
export function resolveSonicLabTarget(workflow: Workflow | undefined, nodeId: string): SonicLabTarget | null {
  const node = workflow?.nodes.find((entry) => entry.id === nodeId)
  if (!node) return null
  if (node.type === FORMAT_TYPE) {
    const source = formattedSource(node)
    return { fileId: readString(source.fileId), mode: 'RT', config: { ...source } }
  }
  if (node.type !== STC_TYPE) return null
  const upstream = upstreamWaveformNode(workflow, nodeId)
  const source = upstream?.type === FORMAT_TYPE ? formattedSource(upstream) : defaultSource()
  const mode = readMode(node.config.mode)
  return {
    fileId: readString(source.fileId),
    mode,
    config: {
      ...defaultSource(),
      ...source,
      mode,
      params: stcParams(node.config),
    },
  }
}

/** Open (or focus) the Sonic Lab for an acoustic node. Returns false for other node types. */
export function openSonicLabForNode(
  workflow: Workflow | null | undefined,
  nodeId: string,
  store: SonicLabWorkspaceStore = useWorkspaceStore,
): boolean {
  const target = resolveSonicLabTarget(workflow ?? undefined, nodeId)
  if (!target) return false
  ensureWorkspace(store.getState())
  const workspace = store.getState()
  const existing = findSonicLabTabId(workspace, sourceKey(target.config))
  if (existing) return workspace.focusPlotInWorkspace(existing)
  return Boolean(workspace.openPlotInWorkspace(SONIC_LAB_TYPE, { name: SONIC_LAB_NAME, config: target.config }))
}

function ensureWorkspace(workspace: SonicLabWorkspaceState): void {
  if (workspace.activeWorkspaceId && workspace.workspaces.some((entry) => entry.id === workspace.activeWorkspaceId)) return
  workspace.createWorkspace('Analysis')
}

/** Reuse an already-open lab for the same source instead of stacking duplicate tabs. */
function findSonicLabTabId(workspace: SonicLabWorkspaceState, key: string | null): string | null {
  const layout = workspace.workspaces.find((entry) => entry.id === workspace.activeWorkspaceId)?.layout.layout
  if (!layout || typeof layout !== 'object') return null
  const stack: LayoutNodeLike[] = [layout as LayoutNodeLike]
  while (stack.length > 0) {
    const node = stack.pop() as LayoutNodeLike
    if (node.type === 'tab' && node.component === SONIC_LAB_TYPE && node.id && sourceKey(node.config) === key) return node.id
    if (node.children) stack.push(...node.children)
  }
  return null
}

/** One tab per source: a database dataset is as distinct as a vault file. */
function sourceKey(config: unknown): string | null {
  if (typeof config !== 'object' || config === null) return null
  const value = config as {
    sourceKind?: unknown
    fileId?: unknown
    tempId?: unknown
    datasetId?: unknown
  }
  const datasetId = readString(value.datasetId)
  const fileId = readString(value.fileId)
  const tempId = readString(value.tempId)
  const database =
    value.sourceKind === 'database' ||
    (value.sourceKind !== 'file' && datasetId !== null)
  if (database) return datasetId ? `dataset:${datasetId}` : null
  if (fileId) return `file:${fileId}`
  return tempId ? `upload:${tempId}` : null
}

function upstreamWaveformNode(workflow: Workflow | undefined, nodeId: string): WorkflowNode | undefined {
  const edge = workflow?.edges.find((entry) => entry.targetNodeId === nodeId && entry.targetPortId === 'waveform')
  return edge ? workflow?.nodes.find((entry) => entry.id === edge.sourceNodeId) : undefined
}

function defaultSource(): Record<string, unknown> {
  return { fileId: null, frame: '60B', waveformChannel: 'WFA3_MONO', depthChannel: null }
}

/** What the formatter last wrote, falling back to its configured defaults. */
function formattedSource(node: WorkflowNode): Record<string, unknown> {
  const waveform = readRecord(node.outputs.waveform)
  const summary = readRecord(node.outputs.summary)
  return {
    fileId: readString(waveform.file_id) ?? readString(summary.file_id),
    frame: readString(waveform.frame) ?? readString(summary.frame) ?? readString(node.config.frame) ?? '60B',
    waveformChannel:
      readString(waveform.waveform_channel) ??
      readString(summary.waveform_channel) ??
      readString(node.config.channel) ??
      'WFA3_MONO',
    depthChannel: readString(waveform.depth_channel) ?? readString(node.config.depthChannel),
  }
}

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function stcParams(config: Record<string, unknown>): Record<string, number> {
  const params: Record<string, number> = {}
  for (const [source, lab] of STC_PARAM_KEYS) {
    const value = config[source]
    if (typeof value === 'number' && Number.isFinite(value)) params[lab] = value
  }
  return params
}

function readMode(value: unknown): SonicMode {
  return value === 'R' || value === 'T' || value === 'RT' ? value : 'RT'
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}
