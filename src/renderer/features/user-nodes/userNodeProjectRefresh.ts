import { useProjectStore } from '../../shared/stores/projectStore'
import type { UserNodeRunResult } from './types'

export function refreshProjectBrowserAfterUserNodePersist(result: UserNodeRunResult): void {
  if (result.status !== 'done') return
  if (result.persisted_outputs.length === 0) return
  void useProjectStore.getState().refreshProjectBrowser().then(() => {
    if (typeof window === 'undefined') return
    window.dispatchEvent(new Event('clastos:well-loaded'))
  })
}
