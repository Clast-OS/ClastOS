import { describe, expect, it } from 'vitest'
import { Actions } from 'flexlayout-react'
import type { Action } from 'flexlayout-react'
import { isDeferredLayoutAction } from './useDockingLayoutSave'

describe('isDeferredLayoutAction', () => {
  it('defers splitter resize persistence actions', () => {
    expect(isDeferredLayoutAction({ type: Actions.ADJUST_WEIGHTS, data: {} } as Action)).toBe(true)
    expect(isDeferredLayoutAction({ type: Actions.ADJUST_BORDER_SPLIT, data: {} } as Action)).toBe(true)
  })

  it('keeps non-resize layout actions immediate', () => {
    expect(isDeferredLayoutAction({ type: Actions.SELECT_TAB, data: {} } as Action)).toBe(false)
  })
})
