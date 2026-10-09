// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { QcSummaryTable, qcSummaryRows } from './QcSummaryTable'

const outputs = {
  summary: {
    status: 'warning',
    curves: [
      {
        well_id: 'w1',
        well_name: 'A-1',
        curve_name: 'CAL',
        measurement: 'caliper',
        flags: ['missing_samples', 'depth_gaps', 'outliers'],
        sample_count: 10,
        valid_count: 9,
        missing_count: 1,
        stats: { depth_gap_count: 1, outlier_count: 2 },
      },
      {
        well_id: 'w1',
        well_name: 'A-1',
        curve_name: 'GR',
        measurement: 'gamma_ray',
        flags: [],
        sample_count: 10,
        valid_count: 10,
        missing_count: 0,
        stats: { depth_gap_count: 0, outlier_count: 0 },
      },
    ],
  },
}

describe('qcSummaryRows', () => {
  it('pulls table rows out of node outputs and skips junk', () => {
    expect(qcSummaryRows(outputs)).toHaveLength(2)
    expect(qcSummaryRows(null)).toEqual([])
    expect(qcSummaryRows({ summary: { curves: [{ curve_name: 'X' }] } })[0]).toMatchObject({
      well: '',
      curve: 'X',
    })
  })
})

describe('QcSummaryTable', () => {
  it('renders one row per audited curve with flag badges', () => {
    const view = render(<QcSummaryTable outputs={outputs} />)
    expect(view.container.textContent).toContain('A-1')
    expect(view.container.textContent).toContain('CAL')
    expect(view.container.textContent).toContain('GR')
    expect(view.container.textContent).toContain('OUT')
    expect(view.container.textContent).toContain('GAP')
    expect(view.container.textContent).toContain('9/10')
    const rows = view.container.querySelectorAll('tbody tr')
    expect(rows).toHaveLength(2)
  })

  it('renders nothing without audited curves', () => {
    expect(render(<QcSummaryTable outputs={null} />).container.textContent).toBe('')
    expect(render(<QcSummaryTable outputs={{ summary: null }} />).container.textContent).toBe('')
  })
})
