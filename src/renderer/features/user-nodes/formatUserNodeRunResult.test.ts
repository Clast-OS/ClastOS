import { describe, expect, it } from 'vitest'
import { formatUserNodeRunResult } from './formatUserNodeRunResult'

describe('formatUserNodeRunResult', () => {
  it('prioritizes error and print output over transport metadata', () => {
    const text = formatUserNodeRunResult({
      node_id: 'vsh',
      status: 'error',
      console: 'debug line',
      outputs: null,
      traceback: 'Traceback...\nline 7',
      duration_ms: 63,
      validation_errors: [],
      persisted_outputs: [],
    })
    expect(text).toContain('Error')
    expect(text).toContain('line 7')
    expect(text).toContain('Print Output')
    expect(text).toContain('debug line')
    expect(text.includes('duration_ms')).toBe(false)
    expect(text.includes('node_id')).toBe(false)
  })

  it('hides structured outputs when nothing was printed', () => {
    const text = formatUserNodeRunResult({
      node_id: 'vsh',
      status: 'done',
      console: null,
      outputs: { summary: { ok: true }, curves: [{ name: 'VSH_SP' }] },
      traceback: null,
      duration_ms: 12,
      validation_errors: [],
      persisted_outputs: [{ curve_id: 'c1', curve_name: 'VSH_SP', well_id: 'well-1', dataset_id: 'dataset-1' }],
    })
    expect(text).toBe('Run completed successfully.')
  })
})
