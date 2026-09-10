import { Circle } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { userNodeFixture } from '../../../user-nodes/userNodeTestFixture'
import type { WorkflowNodeRegistration } from '../nodes/types'
import { buildNodePaletteGroups } from './nodePaletteGroups'

const workflowNode = (
  type: string,
  displayName: string,
  category: WorkflowNodeRegistration['category'],
): WorkflowNodeRegistration => ({
  type,
  displayName,
  description: displayName,
  icon: Circle,
  category,
  kind: 'utility',
  color: '#64748B',
  inputs: [],
  outputs: [],
  defaultConfig: {},
  configFields: [],
  inputBindings: {},
  customization: { config: false, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
})

describe('buildNodePaletteGroups', () => {
  it('merges built-in categories with active user-node categories', () => {
    const groups = buildNodePaletteGroups(
      {
        Source: [workflowNode('scope', 'Scope', 'Source')],
        'Machine Learning': [workflowNode('ml_pca', 'PCA', 'Machine Learning')],
        Computation: [workflowNode('vshale', 'Vshale', 'Computation')],
      },
      [
        { ...userNodeFixture, id: 'custom-vsh', name: 'Custom Vshale', category: 'Petrophysics' },
        { ...userNodeFixture, id: 'bulk-density', name: 'Bulk Density Tool', category: 'Computation' },
        { ...userNodeFixture, id: 'inactive', name: 'Inactive', category: 'Petrophysics', active: false },
      ],
    )

    expect(groups.map((group) => group.category)).toEqual(['Source', 'Computation', 'Machine Learning', 'Petrophysics'])
    expect(groups[1].items.map((item) => item.kind === 'user' ? item.node.name : item.node.displayName))
      .toEqual(['Vshale', 'Bulk Density Tool'])
    expect(groups[2].items.map((item) => item.kind === 'workflow' ? item.node.displayName : item.node.name)).toEqual(['PCA'])
    expect(groups[3].items.length).toBe(1)
  })

  it('keeps palette-created categories visible and groups assigned nodes there', () => {
    const groups = buildNodePaletteGroups(
      {
        Source: [workflowNode('scope', 'Scope', 'Source')],
        Computation: [workflowNode('vshale', 'Vshale', 'Computation')],
      },
      [],
      {
        customCategories: ['Favorites', 'Empty Group'],
        assignments: { 'workflow:vshale': 'Favorites' },
      },
    )

    expect(groups.map((group) => group.category)).toEqual(['Source', 'Empty Group', 'Favorites'])
    expect(groups[2].items.map((item) => item.kind === 'workflow' ? item.node.type : item.node.id))
      .toEqual(['vshale'])
    expect(groups[1].items.length).toBe(0)
  })
})
