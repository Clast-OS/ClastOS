import { getCachedUserNode } from '../../features/user-nodes/userNodeRegistryCache'

const PREFIX = 'user_node:'
const GENERIC = 'User Node'

export function defaultUserNodeLabel(type: string) {
  return savedUserNodeName(type) ?? GENERIC
}

export function resolveUserNodeLabel(type: string, value: unknown) {
  const saved = savedUserNodeName(type)
  const label = typeof value === 'string' ? value.trim() : ''
  if (!saved) return label || GENERIC
  if (!label || label === GENERIC || label === `${GENERIC} ${type.slice(PREFIX.length)}`) return saved
  return label
}

function savedUserNodeName(type: string) {
  return type.startsWith(PREFIX) ? getCachedUserNode(type.slice(PREFIX.length))?.name ?? null : null
}
