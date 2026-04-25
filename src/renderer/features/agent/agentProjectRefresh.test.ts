import { afterEach, describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '../../shared/stores/projectStore'
import { refreshProjectBrowserForToolEvent } from './agentProjectRefresh'

describe('refreshProjectBrowserForToolEvent', () => {
  afterEach(() => {
    useProjectStore.setState({ refreshProjectBrowser: async () => undefined })
  })

  it('refreshes project browser after successful Vshale writes', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 1,
      payload: {
        name: 'calculate_vshale',
        status: 'completed',
        content: '{"status":"success","curves_created":1}',
      },
    })
    expect(refreshProjectBrowser).toHaveBeenCalledOnce()
  })

  it('ignores started Vshale events and read-only tool completions', () => {
    let refreshCount = 0
    const refreshProjectBrowser = async () => { refreshCount += 1 }
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 1,
      payload: { name: 'calculate_vshale', status: 'started', content: '{"args":{}}' },
    })
    refreshProjectBrowserForToolEvent({
      kind: 'tool',
      at: 2,
      payload: { name: 'list_wells', status: 'completed', content: '{"status":"success"}' },
    })
    expect(refreshCount).toBe(0)
  })
})
