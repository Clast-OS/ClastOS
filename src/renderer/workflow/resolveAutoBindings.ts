import type { Well } from '../features/project-browser/types'
import type { WorkflowNodeRegistration } from './nodes/types'

export interface WorkflowBindingMatch {
  curveId: string
  curveName: string
  datasetName: string
  wellName: string
}

const normalize = (value: string) => value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '')

function score(name: string, tokens: string[]) {
  const normalized = normalize(name)
  return tokens.reduce((best, token) => {
    const current = normalize(token)
    if (!current) return best
    if (normalized === current) return Math.max(best, 6)
    if (normalized.startsWith(current) || normalized.endsWith(current)) return Math.max(best, 4)
    if (normalized.includes(current)) return Math.max(best, 2)
    return best
  }, 0)
}

export function resolveAutoBindings(node: WorkflowNodeRegistration, wells: Well[]) {
  return Object.fromEntries(Object.entries(node.inputBindings).flatMap(([portId, rule]) => {
    if (rule.mode !== 'curve_match') return []
    const tokens = [...rule.aliases, ...rule.curveNames]
    let best: WorkflowBindingMatch | null = null
    let bestScore = 0
    wells.forEach((well) => well.datasets.forEach((dataset) => dataset.curves.forEach((curve) => {
      const currentScore = score(curve.name, tokens)
      if (currentScore <= bestScore) return
      bestScore = currentScore
      best = {
        curveId: curve.curve_id,
        curveName: curve.name,
        datasetName: dataset.name,
        wellName: well.well_name,
      }
    })))
    return best ? [[portId, best]] : []
  })) as Record<string, WorkflowBindingMatch>
}
