// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WorkflowRunSummary } from './WorkflowRunSummary'

describe('WorkflowRunSummary', () => {
  it('renders nothing without a readable summary', () => {
    expect(render(<WorkflowRunSummary summary={null} />).container.textContent).toBe('')
    expect(render(<WorkflowRunSummary summary="done" />).container.textContent).toBe('')
    expect(render(<WorkflowRunSummary summary={{ curves: [] }} />).container.textContent).toBe('')
  })

  it('renders QC status, metrics, and issues', () => {
    const view = render(
      <WorkflowRunSummary
        summary={{
          status: 'warning',
          curve_count: 10,
          well_count: 2,
          issues: ['A-1 / GR: 3 outlier(s) beyond 4 sigma.'],
        }}
      />,
    )
    expect(view.container.textContent).toContain('warning')
    expect(view.container.textContent).toContain('Curve Count')
    expect(view.container.textContent).toContain('10')
    expect(view.container.textContent).toContain('3 outlier(s) beyond 4 sigma.')
  })

  it('labels ok status as passed', () => {
    const view = render(<WorkflowRunSummary summary={{ status: 'ok', curve_count: 4 }} />)
    expect(view.container.textContent).toContain('Passed')
  })
})
