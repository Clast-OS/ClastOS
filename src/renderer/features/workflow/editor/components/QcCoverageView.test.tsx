// @vitest-environment jsdom
import { act } from 'react'
import { render, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useWorkflowStore } from '../../store'
import { QcCoverageProperties, QcCoverageView } from './QcCoverageView'

vi.mock('../runWorkflow', () => ({ runWorkflow: vi.fn(async () => null) }))

import { runWorkflow } from '../runWorkflow'

const runWorkflowMock = vi.mocked(runWorkflow)

const curves = [
  {
    well_id: 'w1',
    well_name: 'A-1',
    curve_name: 'CAL',
    measurement: 'caliper',
    flags: ['outliers'],
    sample_count: 10,
    valid_count: 9,
    missing_count: 1,
    outlier_depths: [1000.0],
    valid_intervals: [[1000.0, 1004.0]] as Array<[number, number]>,
    outlier_count: 1,
  },
]

describe('QcCoverageView', () => {
  it('renders the audit plot from tab config', () => {
    const view = render(
      <QcCoverageView
        documentId="doc-1"
        config={{ curves, title: 'QC Audit Coverage' }}
        onConfigChange={() => {}}
      />,
    )
    expect(view.container.textContent).toContain('QC Audit Coverage')
    expect(view.container.textContent).toContain('A-1')
    expect(view.getAllByTestId('qc-outlier-flag')).toHaveLength(1)
  })

  it('handles empty config without crashing', () => {
    const view = render(<QcCoverageView documentId="doc-1" config={null} onConfigChange={() => {}} />)
    expect(view.container.textContent).toContain('QC Audit')
  })
})

describe('QcCoverageProperties', () => {
  it('summarizes curve and outlier counts', () => {
    const view = render(
      <QcCoverageProperties documentId="doc-1" config={{ curves, title: 'QC Audit' }} onConfigChange={() => {}} />,
    )
    expect(view.container.textContent).toContain('1 curve')
    expect(view.container.textContent).toContain('1 outlier')
  })
})

describe('QcCoverageView live node binding', () => {
  it('follows node outputs and re-runs on method switch', async () => {
    runWorkflowMock.mockClear()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Workflow')
    const qcId = store.addNode(workflowId, 'ml_qc_audit', { x: 0, y: 0 })
    store.updateNodeOutputs(workflowId, qcId, {
      summary: {
        status: 'warning',
        curves: [
          {
            well_id: 'w1',
            well_name: 'A-1',
            curve_name: 'CAL',
            measurement: 'caliper',
            flags: ['outliers'],
            sample_count: 10,
            valid_count: 9,
            missing_count: 1,
            outlier_depths: [1000.0],
            valid_intervals: [[1000.0, 1004.0]],
            stats: { outlier_count: 1 },
          },
        ],
      },
    })
    const view = render(
      <QcCoverageView
        documentId="doc-1"
        config={{ workflowId, nodeId: qcId, curves: [], title: 'QC Audit' }}
        onConfigChange={() => {}}
      />,
    )
    expect(view.getAllByTestId('qc-outlier-flag')).toHaveLength(1)
    const select = view.getByLabelText('Outlier method') as HTMLSelectElement
    expect(select.value).toBe('zscore')
    await act(async () => {
      fireEvent.change(select, { target: { value: 'mad' } })
    })
    const node = useWorkflowStore.getState().getNode(workflowId, qcId)
    expect(node?.config.outlierMethod).toBe('mad')
    expect(runWorkflowMock.mock.calls.length).toBeGreaterThan(0)
    document.body.innerHTML = ''
  })
})
