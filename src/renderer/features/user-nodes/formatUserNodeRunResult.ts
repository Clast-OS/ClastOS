import type { UserNodeRunResult } from './types'

export function formatUserNodeRunResult(result: UserNodeRunResult): string {
  const parts = [section('Error', result.traceback), section('Print Output', result.console?.trim())]
  if (result.validation_errors.length) {
    parts.push(section('Validation Errors', result.validation_errors.map((item) => `- ${item}`).join('\n')))
  }
  const outputs = summarizeOutputs(result.outputs)
  if (outputs) parts.push(section('Outputs', JSON.stringify(outputs, null, 2)))
  if (result.persisted_outputs.length) {
    parts.push(section('Saved Outputs', JSON.stringify(result.persisted_outputs, null, 2)))
  }
  return parts.filter(Boolean).join('\n\n') || 'Run completed with no user-facing output.'
}

function summarizeOutputs(value: UserNodeRunResult['outputs']) {
  if (!value) return null
  const curves = Array.isArray(value.curves) ? value.curves.map(summarizeCurve) : value.curves
  return { ...value, ...(curves ? { curves } : {}) }
}

function summarizeCurve(value: unknown) {
  if (!value || typeof value !== 'object') return value
  const curve = value as Record<string, unknown>
  const depth = Array.isArray(curve.depth) ? curve.depth : []
  const values = Array.isArray(curve.values) ? curve.values : []
  return {
    name: curve.name,
    unit: curve.unit,
    samples: values.length || depth.length,
    depth_start: depth[0] ?? null,
    depth_end: depth[depth.length - 1] ?? null,
    well_id: curve.well_id ?? null,
    dataset_id: curve.dataset_id ?? null,
    source_curve_id: curve.source_curve_id ?? null,
  }
}

function section(title: string, body?: string | null) {
  return body ? `${title}\n${body}` : ''
}
