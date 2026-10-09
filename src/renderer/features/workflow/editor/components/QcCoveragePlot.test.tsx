// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { QcCoveragePlot, qcPlotCurves } from './QcCoveragePlot'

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
        outlier_depths: [1000.0, 1000.5],
        valid_intervals: [[1000.0, 1001.5], [1002.5, 1004.0]],
        stats: { outlier_count: 2 },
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
        outlier_depths: [],
        valid_intervals: [[1000.0, 1004.5]],
        stats: { outlier_count: 0 },
      },
    ],
  },
}

describe('qcPlotCurves', () => {
  it('pulls plottable curves out of node outputs and skips junk', () => {
    expect(qcPlotCurves(outputs)).toHaveLength(2)
    expect(qcPlotCurves(null)).toEqual([])
    expect(qcPlotCurves({ summary: null })).toEqual([])
    expect(qcPlotCurves({ summary: { curves: [{ curve_name: 'X' }] } })).toEqual([])
  })
})

describe('QcCoveragePlot', () => {
  it('renders one white outlier band per outlier depth and the well name', () => {
    const view = render(<QcCoveragePlot curves={qcPlotCurves(outputs)} />)
    expect(view.container.textContent).toContain('A-1')
    expect(view.container.textContent).toContain('Outlier')
    expect(view.getAllByTestId('qc-outlier-flag')).toHaveLength(2)
    const flags = view.getAllByTestId('qc-outlier-flag')
    expect(flags[0].getAttribute('fill')).toBe('#FFFFFF')
  })

  it('shows an empty state with no audited curves', () => {
    const view = render(<QcCoveragePlot curves={[]} />)
    expect(view.container.textContent).toContain('Run the QC Audit node')
    expect(view.queryAllByTestId('qc-outlier-flag')).toHaveLength(0)
  })

  it('badges wells that carry outliers', () => {
    const view = render(<QcCoveragePlot curves={qcPlotCurves(outputs)} />)
    expect(view.container.textContent).toContain('OUT')
  })
})
