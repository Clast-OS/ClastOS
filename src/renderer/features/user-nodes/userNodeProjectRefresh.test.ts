import { describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '../../shared/stores/projectStore'
import type { UserNodeRunResult } from './types'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'

const result = (
  persisted: Record<string, unknown>[],
  status: UserNodeRunResult['status'] = 'done',
): UserNodeRunResult => ({
  node_id: 'node',
  status,
  outputs: {},
  duration_ms: 1,
  validation_errors: [],
  persisted_outputs: persisted,
})

describe('refreshProjectBrowserAfterUserNodePersist', () => {
  it('refreshes when a user node persisted outputs', () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'c1' }]))
    expect(refreshProjectBrowser).toHaveBeenCalledOnce()
  })

  it('ignores dry results without persisted outputs', () => {
    let calls = 0
    const refreshProjectBrowser = async () => { calls += 1 }
    useProjectStore.setState({ refreshProjectBrowser })
    refreshProjectBrowserAfterUserNodePersist(result([]))
    refreshProjectBrowserAfterUserNodePersist(result([{ curve_id: 'c1' }], 'invalid_output'))
    expect(calls).toBe(0)
  })
})
