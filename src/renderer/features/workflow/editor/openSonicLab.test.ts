import { describe, expect, it, vi } from 'vitest'
import type { IJsonModel } from 'flexlayout-react'

import { defaultLayout, type Workspace } from '../../../stores/workspaceState'
import { useWorkflowStore } from '../store'
import { openSonicLabForNode, resolveSonicLabTarget } from './openSonicLab'

function newWorkflow(name: string): string {
  return useWorkflowStore.getState().createWorkflow(name)
}

function addNode(workflowId: string, type: string, config: Record<string, unknown> = {}): string {
  return useWorkflowStore.getState().addNode(workflowId, type, { x: 0, y: 0 }, config)
}

function setOutputs(workflowId: string, nodeId: string, outputs: Record<string, unknown>): void {
  useWorkflowStore.getState().updateNodeOutputs(workflowId, nodeId, outputs)
}

const FORMAT_OUTPUTS = {
  waveform: {
    file_id: 'file-1',
    frame: '40B',
    waveform_channel: 'WFA1_MONO',
    depth_channel: 'TDEP',
  },
  summary: { file_id: 'file-1', frame: '40B', waveform_channel: 'WFA1_MONO' },
}

function makeLayout(): IJsonModel {
  return defaultLayout()
}

function fakeStore(overrides: Partial<{
  activeWorkspaceId: string | null
  workspaces: Workspace[]
}> = {}) {
  const state = {
    activeWorkspaceId: 'ws-1',
    workspaces: [{ id: 'ws-1', name: 'Analysis', layout: makeLayout(), createdAt: 0, modifiedAt: 0 }] as Workspace[],
    createWorkspace: vi.fn(),
    openPlotInWorkspace: vi.fn(() => 'sonic_lab-1'),
    focusPlotInWorkspace: vi.fn(() => true),
    ...overrides,
  }
  return { getState: () => state }
}

describe('resolveSonicLabTarget', () => {
  it('opens the formatter on the DLIS its last run resolved', () => {
    const workflowId = newWorkflow('Acoustic')
    const formatter = addNode(workflowId, 'acoustic_format')
    setOutputs(workflowId, formatter, FORMAT_OUTPUTS)

    expect(resolveSonicLabTarget(useWorkflowStore.getState().getWorkflow(workflowId), formatter)).toEqual({
      fileId: 'file-1',
      mode: 'RT',
      config: {
        fileId: 'file-1',
        frame: '40B',
        waveformChannel: 'WFA1_MONO',
        depthChannel: 'TDEP',
      },
    })
  })

  it('opens an unrun formatter with no file and its configured defaults', () => {
    const workflowId = newWorkflow('Acoustic')
    const formatter = addNode(workflowId, 'acoustic_format', { channel: 'WFA2_MONO', frame: '60B' })

    expect(resolveSonicLabTarget(useWorkflowStore.getState().getWorkflow(workflowId), formatter)).toEqual({
      fileId: null,
      mode: 'RT',
      config: { fileId: null, frame: '60B', waveformChannel: 'WFA2_MONO', depthChannel: null },
    })
  })

  it('carries the upstream formatter file and STC settings into the lab', () => {
    const workflowId = newWorkflow('Acoustic')
    const store = useWorkflowStore.getState()
    const formatter = addNode(workflowId, 'acoustic_format')
    setOutputs(workflowId, formatter, FORMAT_OUTPUTS)
    const stc = addNode(workflowId, 'acoustic_stc', {
      mode: 'T', cohThr: 0.5, pLo: 45, pHi: 180, sLo: 210, sHi: 480, winUs: 400,
    })
    store.addEdge(workflowId, { sourceNodeId: formatter, sourcePortId: 'waveform', targetNodeId: stc, targetPortId: 'waveform' })

    expect(resolveSonicLabTarget(store.getWorkflow(workflowId), stc)).toEqual({
      fileId: 'file-1',
      mode: 'T',
      config: {
        fileId: 'file-1',
        frame: '40B',
        waveformChannel: 'WFA1_MONO',
        depthChannel: 'TDEP',
        mode: 'T',
        params: {
          cohThr: 0.5, pMin: 45, pMax: 180, sMin: 210, sMax: 480, winUs: 400,
          nrsa: 7, nshots: 7,
        },
      },
    })
  })

  it('returns null for nodes with no lab view', () => {
    const workflowId = newWorkflow('Acoustic')
    const phit = addNode(workflowId, 'phit')
    expect(resolveSonicLabTarget(useWorkflowStore.getState().getWorkflow(workflowId), phit)).toBeNull()
  })
})

describe('openSonicLabForNode', () => {
  it('opens a Sonic Lab tab seeded with the resolved formatter output', () => {
    const workflowId = newWorkflow('Acoustic')
    const formatter = addNode(workflowId, 'acoustic_format')
    setOutputs(workflowId, formatter, FORMAT_OUTPUTS)
    const store = fakeStore()

    expect(openSonicLabForNode(useWorkflowStore.getState().getWorkflow(workflowId), formatter, store)).toBe(true)
    expect(store.getState().openPlotInWorkspace).toHaveBeenCalledWith('sonic_lab', {
      name: 'Sonic Processing Lab',
      config: { fileId: 'file-1', frame: '40B', waveformChannel: 'WFA1_MONO', depthChannel: 'TDEP' },
    })
  })

  it('focuses an existing lab tab for the same file instead of opening a duplicate', () => {
    const workflowId = newWorkflow('Acoustic')
    const formatter = addNode(workflowId, 'acoustic_format')
    setOutputs(workflowId, formatter, FORMAT_OUTPUTS)
    const layout: IJsonModel = {
      ...makeLayout(),
      layout: { type: 'tab', id: 'sonic_lab-existing', name: 'Sonic Processing Lab', component: 'sonic_lab', config: { fileId: 'file-1' } } as unknown as IJsonModel['layout'],
    }
    const store = fakeStore({ workspaces: [{ id: 'ws-1', name: 'Analysis', layout, createdAt: 0, modifiedAt: 0 }] })

    expect(openSonicLabForNode(useWorkflowStore.getState().getWorkflow(workflowId), formatter, store)).toBe(true)
    expect(store.getState().focusPlotInWorkspace).toHaveBeenCalledWith('sonic_lab-existing')
    expect(store.getState().openPlotInWorkspace).not.toHaveBeenCalled()
  })

  it('does not focus a database tab that still carries the same file id', () => {
    const workflowId = newWorkflow('Acoustic')
    const formatter = addNode(workflowId, 'acoustic_format')
    setOutputs(workflowId, formatter, FORMAT_OUTPUTS)
    const layout: IJsonModel = {
      ...makeLayout(),
      layout: {
        type: 'tab',
        id: 'sonic_lab-database',
        name: 'Sonic Processing Lab',
        component: 'sonic_lab',
        config: { sourceKind: 'database', datasetId: 'ds-1', fileId: 'file-1' },
      } as unknown as IJsonModel['layout'],
    }
    const store = fakeStore({ workspaces: [{ id: 'ws-1', name: 'Analysis', layout, createdAt: 0, modifiedAt: 0 }] })

    expect(openSonicLabForNode(useWorkflowStore.getState().getWorkflow(workflowId), formatter, store)).toBe(true)
    expect(store.getState().openPlotInWorkspace).toHaveBeenCalled()
    expect(store.getState().focusPlotInWorkspace).not.toHaveBeenCalled()
  })

  it('creates an analysis workspace when none is active', () => {
    const workflowId = newWorkflow('Acoustic')
    const formatter = addNode(workflowId, 'acoustic_format')
    const store = fakeStore({ activeWorkspaceId: null, workspaces: [] })

    openSonicLabForNode(useWorkflowStore.getState().getWorkflow(workflowId), formatter, store)
    expect(store.getState().createWorkspace).toHaveBeenCalledWith('Analysis')
  })

  it('ignores nodes that are not acoustic', () => {
    const workflowId = newWorkflow('Acoustic')
    const phit = addNode(workflowId, 'phit')
    const store = fakeStore()

    expect(openSonicLabForNode(useWorkflowStore.getState().getWorkflow(workflowId), phit, store)).toBe(false)
    expect(store.getState().openPlotInWorkspace).not.toHaveBeenCalled()
  })
})
