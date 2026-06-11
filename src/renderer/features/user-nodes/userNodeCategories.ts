export const DEFAULT_USER_NODE_CATEGORY = 'User Nodes'

export interface UserNodeCategoryGroup<T> {
  category: string
  nodes: T[]
}

export function userNodeCategoryLabel(category: string | null | undefined): string {
  const trimmed = category?.trim()
  if (!trimmed || trimmed.toLowerCase() === 'user') return DEFAULT_USER_NODE_CATEGORY
  return trimmed
}

export function groupUserNodesByCategory<T extends { category: string; name: string }>(
  nodes: T[],
): UserNodeCategoryGroup<T>[] {
  const groups = new Map<string, T[]>()
  nodes.forEach((node) => {
    const label = userNodeCategoryLabel(node.category)
    groups.set(label, [...(groups.get(label) ?? []), node])
  })
  return Array.from(groups, ([category, items]) => ({
    category,
    nodes: [...items].sort((left, right) => left.name.localeCompare(right.name)),
  })).sort((left, right) => categorySort(left.category, right.category))
}

function categorySort(left: string, right: string) {
  if (left === DEFAULT_USER_NODE_CATEGORY) return -1
  if (right === DEFAULT_USER_NODE_CATEGORY) return 1
  return left.localeCompare(right)
}
