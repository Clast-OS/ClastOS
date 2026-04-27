import type { UserNodeRecord } from './types'

export const userNodeStatus = (node: UserNodeRecord) => {
  if (!node.valid) return 'Invalid'
  if (node.agent_visible) return 'Agent visible'
  if (node.active) return 'Manual only'
  return 'Inactive'
}
