import type { UserNodeRunResult } from './types'

export function formatUserNodeRunResult(result: UserNodeRunResult): string {
  const parts = [section('Error', result.traceback), section('Print Output', result.console?.trim())]
  if (result.validation_errors.length) {
    parts.push(section('Validation Errors', result.validation_errors.map((item) => `- ${item}`).join('\n')))
  }
  return parts.filter(Boolean).join('\n\n') || 'Run completed successfully.'
}

function section(title: string, body?: string | null) {
  return body ? `${title}\n${body}` : ''
}
