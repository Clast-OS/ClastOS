import { describe, expect, it } from 'vitest'
import { getPlotRegistration } from '..'
import { getNodeByType } from '../../features/workflow/editor/nodes'
import { UserNodesPlot } from '.'

describe('UserNodesPlot', () => {
  it('registers as a workspace pane', () => {
    expect(UserNodesPlot.type).toBe('user_nodes')
    expect(getPlotRegistration('user_nodes')?.displayName).toBe('User Nodes')
  })

  it('does not register as a workflow computation node', () => {
    expect(getNodeByType('user_nodes')).toBe(undefined)
  })
})
