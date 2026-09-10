import { DEFAULT_USER_NODE_CATEGORY, groupUserNodesByCategory } from '../../../user-nodes/userNodeCategories'
import type { UserNodeRecord } from '../../../user-nodes/types'
import type { WorkflowNodeRegistration } from '../nodes/types'

export type NodePaletteItem =
  | { kind: 'workflow'; node: WorkflowNodeRegistration }
  | { kind: 'user'; node: UserNodeRecord }

interface SourcePaletteItem {
  category: string
  item: NodePaletteItem
}

export interface NodePaletteGroup {
  category: string
  items: NodePaletteItem[]
}

export interface NodePalettePreferences {
  assignments: Record<string, string>
  customCategories: string[]
}

const CATEGORY_ORDER = [
  'Selection',
  'Source',
  'QC',
  'Computation',
  'Machine Learning',
  'Plot',
  'Visualization',
  'Output',
  'Utility',
  'Control',
]

export function buildNodePaletteGroups(
  nodesByCategory: Record<string, WorkflowNodeRegistration[]>,
  userNodes: UserNodeRecord[],
  preferences: NodePalettePreferences = { assignments: {}, customCategories: [] },
): NodePaletteGroup[] {
  const groups = new Map<string, NodePaletteItem[]>()
  preferences.customCategories.forEach((category) => ensureGroup(groups, category))
  sourcePaletteItems(nodesByCategory, userNodes).forEach(({ category, item }) => {
    const assignedCategory = preferences.assignments[paletteItemId(item)]
    const displayCategory = assignedCategory?.trim() || category
    ensureGroup(groups, displayCategory)
    groups.get(displayCategory)?.push(item)
  })
  return orderedCategories(groups).map((category) => ({
    category,
    items: groups.get(category) ?? [],
  }))
}

export function paletteItemId(item: NodePaletteItem) {
  return item.kind === 'user' ? `user:${item.node.scope}:${item.node.id}` : `workflow:${item.node.type}`
}

function sourcePaletteItems(
  nodesByCategory: Record<string, WorkflowNodeRegistration[]>,
  userNodes: UserNodeRecord[],
): SourcePaletteItem[] {
  const items: SourcePaletteItem[] = []
  Object.entries(nodesByCategory).forEach(([category, nodes]) => {
    nodes.forEach((node) => items.push({ category, item: { kind: 'workflow', node } }))
  })
  groupUserNodesByCategory(userNodes.filter((node) => node.active && node.valid)).forEach((group) => {
    group.nodes.forEach((node) => items.push({ category: group.category, item: { kind: 'user', node } }))
  })
  return items
}

function ensureGroup(groups: Map<string, NodePaletteItem[]>, category: string) {
  if (!groups.has(category)) groups.set(category, [])
}

function orderedCategories(groups: Map<string, NodePaletteItem[]>) {
  const known = CATEGORY_ORDER.filter((category) => groups.has(category))
  const custom = Array.from(groups.keys())
    .filter((category) => !CATEGORY_ORDER.includes(category))
    .sort((left, right) => {
      if (left === DEFAULT_USER_NODE_CATEGORY) return -1
      if (right === DEFAULT_USER_NODE_CATEGORY) return 1
      return left.localeCompare(right)
    })
  return [...known, ...custom]
}
