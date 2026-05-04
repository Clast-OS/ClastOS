import { describe, expect, it } from 'vitest'
import { getActiveWorkspaceTab } from './activeWorkspaceTab'

describe('getActiveWorkspaceTab', () => {
  it('returns the selected tab from the active tabset', () => {
    const active = getActiveWorkspaceTab({
      global: {},
      borders: [],
      layout: {
        type: 'row',
        children: [
          { type: 'tabset', active: false, selected: 0, children: [{ type: 'tab', id: 'a', component: 'crossplot' }] },
          { type: 'tabset', active: true, selected: 1, children: [{ type: 'tab', id: 'b', component: 'well_canvas' }, { type: 'tab', id: 'c', component: 'workflow' }] },
        ],
      },
    })
    expect(active).toEqual({ documentId: 'c', component: 'workflow' })
  })
})
