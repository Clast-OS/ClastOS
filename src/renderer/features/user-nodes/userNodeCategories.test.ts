import { describe, expect, it } from 'vitest'
import { groupUserNodesByCategory, userNodeCategoryLabel } from './userNodeCategories'

describe('userNodeCategories', () => {
  it('normalizes blank and legacy user categories to the default palette group', () => {
    expect(userNodeCategoryLabel('')).toBe('User Nodes')
    expect(userNodeCategoryLabel(' User ')).toBe('User Nodes')
    expect(userNodeCategoryLabel('Petrophysics')).toBe('Petrophysics')
  })

  it('groups user nodes by category and sorts nodes inside each group', () => {
    const groups = groupUserNodesByCategory([
      { name: 'Zeta', category: 'Petrophysics' },
      { name: 'Alpha', category: 'Petrophysics' },
      { name: 'Scratch', category: 'User' },
    ])

    expect(groups.map((group) => group.category)).toEqual(['User Nodes', 'Petrophysics'])
    expect(groups[1].nodes.map((node) => node.name)).toEqual(['Alpha', 'Zeta'])
  })
})
