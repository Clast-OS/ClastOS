import type { UserNodeRecord } from './types'

const cache = new Map<string, UserNodeRecord>()

export function clearUserNodeCache() {
  cache.clear()
}

export function getCachedUserNode(id: string) {
  return cache.get(id)
}

export function rememberUserNode(node: UserNodeRecord) {
  cache.set(node.id, node)
}

export function rememberUserNodes(nodes: UserNodeRecord[]) {
  nodes.forEach(rememberUserNode)
}
