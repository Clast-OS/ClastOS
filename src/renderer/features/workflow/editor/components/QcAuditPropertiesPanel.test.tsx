// @vitest-environment jsdom
import { act } from 'react'
import ReactDOMClient from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent } from '../../../../test-utils'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { QcAuditPropertiesPanel } from './QcAuditPropertiesPanel'

const openPlotInWorkspace = vi.fn()
vi.mock('../../../../stores/workspaceStore', () => ({
  useWorkspaceStore: (selector: (state: { openPlotInWorkspace: unknown }) => unknown) =>
    selector({ openPlotInWorkspace }),
}))

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

const renderPanel = async (workflowId: string, nodeId: string) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = ReactDOMClient.createRoot(container)
  const Harness = ({ workflowId: id, nodeId: nid }: { workflowId: string; nodeId: string }) => {
    const config = useWorkflowStore((s) => s.getWorkflow(id)?.nodes.find((node) => node.id === nid)?.config) ?? {}
    return <QcAuditPropertiesPanel workflowId={id} nodeId={nid} config={config} />
  }
  await act(async () => {
    root.render(<Harness workflowId={workflowId} nodeId={nodeId} />)
  })
  return { container }
}

const boxes = (container: Element): HTMLInputElement[] =>
  [...container.querySelectorAll('input[type="checkbox"]')] as HTMLInputElement[]

describe('QcAuditPropertiesPanel', () => {
  beforeEach(() => {
    openPlotInWorkspace.mockClear()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    useProjectStore.setState({ wells: [] })
  })

  afterEach(() => {
    document.body.innerHTML = ''
    useProjectStore.setState({ wells: [] })
  })

  function setup() {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Workflow 1')
    const scopeId = store.addNode(workflowId, 'scope', { x: 0, y: 0 }, {
      requirements: [
        { axis: 'measurement', value: 'gamma_ray', source: 'ml_hint' },
        { axis: 'measurement', value: 'bulk_density', source: 'ml_hint' },
      ],
      selection: {
        well_ids: ['w1'],
        dataset_name_filter: ['Raw LAS'],
        curve_name_filter: ['GR', 'RHOB'],
        interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
      },
    })
    const qcId = store.addNode(workflowId, 'ml_qc_audit', { x: 120, y: 0 })
    store.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: qcId, targetPortId: 'scope' })
    return { workflowId, qcId }
  }

  it('renders no curve picker — the audit covers the whole scope', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    expect(boxes(container)).toHaveLength(0)
    expect(container.textContent).toContain('Audits all')
    expect(container.textContent).toContain('GR')
    expect(container.textContent).toContain('RHOB')
  })

  it('ignores legacy featureMeasurements config instead of narrowing', async () => {
    const { workflowId, qcId } = setup()
    useWorkflowStore.getState().updateNodeConfig(workflowId, qcId, { featureMeasurements: 'GR', targetMeasurement: 'RHOB' })
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    expect(boxes(container)).toHaveLength(0)
    // Both scope curves still listed even though legacy config names one.
    expect(container.textContent).toContain('GR')
    expect(container.textContent).toContain('RHOB')
  })

  it('prompts to connect a scope when unwired', async () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Workflow 2')
    const qcId = store.addNode(workflowId, 'ml_qc_audit', { x: 0, y: 0 })
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    expect(container.textContent).toContain('Connect a Scope node')
  })

  it('opens the audit plot in a new tab once the node has audited curves', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    const plotButton = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Plot')
    expect(plotButton).toBeTruthy()
    expect((plotButton as HTMLButtonElement).disabled).toBe(true)
    useWorkflowStore.getState().updateNodeOutputs(workflowId, qcId, {
      summary: {
        status: 'ok',
        curves: [
          {
            well_id: 'w1',
            well_name: 'A-1',
            curve_name: 'GR',
            measurement: 'gamma_ray',
            flags: [],
            sample_count: 10,
            valid_count: 10,
            missing_count: 0,
            outlier_depths: [],
            valid_intervals: [[1000, 1004.5]],
            stats: { outlier_count: 0 },
          },
        ],
      },
    })
    await act(flush)
    await act(async () => {
      fireEvent.click(plotButton!)
    })
    expect(openPlotInWorkspace).toHaveBeenCalledWith(
      'qc_coverage',
      expect.objectContaining({
        name: expect.stringContaining('QC Audit'),
        config: expect.objectContaining({ title: 'QC Audit Coverage' }),
      }),
    )
    const passedConfig = openPlotInWorkspace.mock.calls[0][1].config as { curves: unknown[] }
    expect(passedConfig.curves).toHaveLength(1)
  })

  it('surfaces the downstream Train target instead of picking it here', async () => {
    const { workflowId, qcId } = setup()
    const store = useWorkflowStore.getState()
    const trainId = store.addNode(workflowId, 'ml_train_regressor', { x: 240, y: 0 }, { targetMeasurement: 'DT' })
    store.addEdge(workflowId, { sourceNodeId: qcId, sourcePortId: 'clean_scope', targetNodeId: trainId, targetPortId: 'scope' })
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    expect(container.textContent).toContain('Prediction target (set in Train)')
    expect(container.textContent).toContain('DT')
  })

  it('points at the Train node when no target is set downstream', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    expect(container.textContent).toContain('No prediction target set yet')
  })
})
