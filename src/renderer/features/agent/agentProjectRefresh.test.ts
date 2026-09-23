import { afterEach, describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '../../shared/stores/projectStore'
import { refreshProjectBrowserForToolEvent } from './agentProjectRefresh'

describe('refreshProjectBrowserForToolEvent', () => {
  afterEach(() => {
    useProjectStore.setState({ refreshProjectBrowser: async () => undefined })
  })

  it('refreshes project browser after SOP persisted outputs', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 1,
      payload: {
        name: 'execute_sop_plan',
        status: 'completed',
        content: '{"status":"done","persisted_outputs":[{"curve_id":"c1","well_id":"w1"}]}',
      },
    })
    expect(refreshProjectBrowser).toHaveBeenCalledWith({ invalidateCanvas: false })
  })

  it('refreshes project browser after agent commit_log', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 1,
      payload: {
        name: 'commit_log',
        status: 'completed',
        content: '{"status":"complete","well_id":"w1","stats":{"curves_written":2}}',
      },
    })
    expect(refreshProjectBrowser).toHaveBeenCalledWith({ invalidateCanvas: false })
  })

  it('refreshes project browser after folder load with commits', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 1,
      payload: {
        name: 'load_files_from_folder',
        status: 'completed',
        content: '{"status":"partial","results":[{"file_name":"a.las","status":"committed"},{"file_name":"b.las","status":"failed"}]}',
      },
    })
    expect(refreshProjectBrowser).toHaveBeenCalledWith({ invalidateCanvas: false })
  })

  it('skips refresh for dry runs, failures, and reads', () => {
    let refreshCount = 0
    const refreshProjectBrowser = async () => { refreshCount += 1 }
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 1,
      payload: {
        name: 'load_files_from_folder',
        status: 'completed',
        content: '{"status":"partial","results":[{"file_name":"a.las","status":"vaulted_not_committed"}]}',
      },
    })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 2,
      payload: { name: 'commit_log', status: 'completed', content: '{"status":"failed"}' },
    })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 3,
      payload: { name: 'analyze_las', status: 'completed', content: '{"curve_count":2}' },
    })
    expect(refreshCount).toBe(0)
  })

  it('ignores started SOP events and read-only tool completions', () => {
    let refreshCount = 0
    const refreshProjectBrowser = async () => { refreshCount += 1 }
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 1,
      payload: { name: 'execute_sop_plan', status: 'started', content: '{"args":{}}' },
    })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 2,
      payload: { name: 'list_wells', status: 'completed', content: '{"status":"success"}' },
    })
    expect(refreshCount).toBe(0)
  })
})
