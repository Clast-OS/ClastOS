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

  it('checks every scope measurement by default with no typing', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    const labels = boxes(container).map((box) => box.parentElement?.textContent)
    expect(labels.join(' ')).toContain('GR')
    expect(labels.join(' ')).toContain('RHOB')
    expect(boxes(container).every((box) => box.checked)).toBe(true)
    expect(container.textContent).toContain('2 selected')
  })

  it('unticking writes the explicit remainder into node config', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    const first = boxes(container)[0]
    await act(async () => {
      fireEvent.click(first)
    })
    const node = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === qcId)
    expect(node?.config.featureMeasurements).toBe('RHOB')
    expect(boxes(container).filter((box) => box.checked)).toHaveLength(1)
  })

  it('locks in the displayed features when a target is picked', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    const select = container.querySelector('select[aria-label="Target curve"]') as HTMLSelectElement
    await act(async () => {
      fireEvent.change(select, { target: { value: 'GR' } })
    })
    const node = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === qcId)
    // All displayed features materialize so the Scope keeps passing them
    // alongside the target instead of collapsing to the target alone.
    expect(node?.config.targetMeasurement).toBe('GR')
    expect(String(node?.config.featureMeasurements).split(',').map((item) => item.trim()).sort()).toEqual(['GR', 'RHOB'])
  })

  it('keeps the full feature list explicit while a target is set', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    const select = container.querySelector('select[aria-label="Target curve"]') as HTMLSelectElement
    await act(async () => {
      fireEvent.change(select, { target: { value: 'GR' } })
    })
    // Unticking then re-ticking all boxes restores the full explicit list,
    // so "select all curves" keeps working with a target set.
    const [first] = boxes(container)
    await act(async () => {
      fireEvent.click(first)
    })
    await act(async () => {
      fireEvent.click(first)
    })
    const node = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === qcId)
    expect(String(node?.config.featureMeasurements).split(',').map((item) => item.trim()).sort()).toEqual(['GR', 'RHOB'])
  })

  it('offers scope measurements as target options', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    const select = container.querySelector('select[aria-label="Target curve"]') as HTMLSelectElement
    expect(select).toBeTruthy()
    expect(select.textContent).toContain('GR')
  })

  it('lists inventory curves beyond what the scope currently passes', async () => {
    useProjectStore.setState({
      wells: [
        {
          well_id: 'w1',
          well_name: 'A-1',
          datasets: [
            {
              id: 'd1',
              name: 'Raw LAS',
              dataset_type: 'las',
              curves: [
                { curve_id: 'c1', name: 'GR', curve_type: 'log', point_count: 10, measurement: 'gamma_ray' },
                { curve_id: 'c2', name: 'CAL', curve_type: 'log', point_count: 10, measurement: 'caliper' },
              ],
            },
          ],
        },
      ],
    })
    const { workflowId, qcId } = setup()
    // Narrow the audit so the scope only passes GR…
    useWorkflowStore.getState().updateNodeConfig(workflowId, qcId, { featureMeasurements: 'GR' })
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    // …yet every available curve stays visible and selectable.
    const labels = boxes(container).map((box) => box.parentElement?.textContent)
    expect(labels.join(' ')).toContain('caliper')
    const caliper = boxes(container).find((box) => box.parentElement?.textContent?.includes('caliper'))
    expect(caliper?.checked).toBe(false)
  })

  it('select all restores audit-everything with no target', async () => {
    const { workflowId, qcId } = setup()
    const { container } = await renderPanel(workflowId, qcId)
    await act(flush)
    const [first] = boxes(container)
    await act(async () => {
      fireEvent.click(first)
    })
    expect(useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === qcId)?.config.featureMeasurements).toBe('RHOB')
    const selectAll = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Select all')
    expect(selectAll).toBeTruthy()
    await act(async () => {
      fireEvent.click(selectAll!)
    })
    const node = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === qcId)
    expect(node?.config.featureMeasurements).toBe('')
    expect(boxes(container).every((box) => box.checked)).toBe(true)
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
})
