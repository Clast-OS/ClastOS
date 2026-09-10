import type { AgentApproval } from './types'

type ApprovalArgs = Record<string, unknown>

function parseArgs(value: unknown): ApprovalArgs {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown
      return parseArgs(parsed)
    } catch {
      return {}
    }
  }
  return typeof value === 'object' && value !== null ? value as ApprovalArgs : {}
}

function boolText(value: unknown): string {
  return value === false ? 'without writing outputs' : 'and persist outputs'
}

function sopApproval(args: ApprovalArgs): string {
  const command = typeof args.command === 'string' ? args.command : 'the selected SOP'
  return `Run ${command} ${boolText(args.write_enabled)} in the active project.`
}

function genericApproval(approval: AgentApproval, args: ApprovalArgs): string {
  const target = typeof args.name === 'string' ? ` for ${args.name}` : ''
  const name = approval.name.replace(/_/g, ' ')
  if (approval.kind === 'destructive') return `Allow ${name}${target}. This may remove project data.`
  return `Allow ${name}${target} to update the active project.`
}

export function approvalSummary(approval: AgentApproval): string {
  const args = parseArgs(approval.arguments)
  if (approval.preview) return approval.preview
  if (approval.name === 'execute_sop_plan') return sopApproval(args)
  return genericApproval(approval, args)
}

export function approvalDetails(approval: AgentApproval): ApprovalArgs {
  return parseArgs(approval.arguments)
}
