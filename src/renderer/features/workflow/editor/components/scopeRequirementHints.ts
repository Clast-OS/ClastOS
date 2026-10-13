import type { UserNodeRecord } from '../../../user-nodes/types'
import { isUserNodeType } from '../nodes/userNode'
import type { ScopeRequirement } from '../contracts/scopeV1'
import type { WorkflowEdge, WorkflowNode } from '../types'
import type { WorkflowNodeRegistration } from '../nodes/types'

type GetRegistration = (type: string) => WorkflowNodeRegistration | undefined

export function downstreamRequirements(
  edges: WorkflowEdge[],
  nodes: WorkflowNode[],
  sourceNodeId: string,
  userNodes: UserNodeRecord[],
  getNodeByType: GetRegistration,
): ScopeRequirement[] {
  const requirements: ScopeRequirement[] = []
  for (const edge of edges.filter((item) => item.sourceNodeId === sourceNodeId)) {
    const node = nodes.find((item) => item.id === edge.targetNodeId)
    if (!node) continue
    requirements.push(...registrationRequirements(getNodeByType(node.type), node))
    requirements.push(...userNodeRequirements(node.type, userNodes))
  }
  return uniqueRequirements(requirements)
}

export function userNodeRequirements(type: string, nodes: UserNodeRecord[]): ScopeRequirement[] {
  if (!isUserNodeType(type)) return []
  const nodeId = type.slice('user_node:'.length)
  const node = nodes.find((item) => item.id === nodeId)
  if (!node) return []
  return node.inputs.flatMap((input) => {
    if (input.type !== 'Curve') return []
    return [
      ...input.requirements.measurements.map((value) => req('measurement', value)),
      ...input.requirements.curve_names.map((value) => req('mnemonic', value)),
    ]
  })
}

export function uniqueRequirements(items: ScopeRequirement[]): ScopeRequirement[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = `${item.axis}:${item.value.toLowerCase()}`
    if (!item.value || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function registrationRequirements(reg: WorkflowNodeRegistration | undefined, node: WorkflowNode): ScopeRequirement[] {
  // QC Audit is agnostic: it audits everything the Scope passes and carries
  // no curve requirements of its own. Letting its legacy featureMeasurements
  // config push requirements into Scope only duplicates the Train/Benchmark
  // picks the user already made.
  if (node.type === 'ml_qc_audit') return [];
  const configured = configuredFeatureRequirements(node.config);
  // Inherit mode: empty features means "train on whatever the Scope passes"
  // (the backend falls back to the Scope requirements). Pushing just the
  // target here would overwrite the Scope's manual feature list with the
  // target alone and starve the fit — so contribute nothing and let the
  // Scope list stand. The Train run validates the target is in Scope.
  if ((node.type === 'ml_train_regressor' || node.type === 'ml_model_benchmark') && configured.length === 0) return [];
  const target = targetRequirement(node);
  if (configured.length > 0) return [...configured, ...target];
  const values = reg?.scopeHints?.requiredMeasurements ?? [];
  // vshale and phit keep their specialized hint sources; every other
  // scope-driven node (ML and QC) uses ml_hint so the Scope panel labels
  // the chips correctly.
  // Generic nodes are agnostic (requiredMeasurements = []): only explicitly
  // configured features/targets and specialized-node priors reach the Scope.
  const source: ScopeRequirement['source'] = reg?.type === 'vshale' ? 'vshale_hint' : reg?.type === 'phit' ? 'phit_hint' : 'ml_hint';
  return [
    ...values.map((value) => ({
      axis: 'measurement' as const,
      value,
      source,
    })),
    ...target,
  ];
}

/** Nodes needing a labeled target (Train, Benchmark) scope it too,
 *  or training/benchmark rows carry no label. QC Audit is agnostic and
 *  contributes nothing. */
const TARGET_SCOPING_TYPES = new Set(['ml_train_regressor', 'ml_model_benchmark']);

function targetRequirement(node: WorkflowNode): ScopeRequirement[] {
  if (!TARGET_SCOPING_TYPES.has(node.type)) return [];
  const raw = node.config.targetMeasurement;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const value = raw.includes(':') ? raw.split(':', 2)[1].trim() : raw.trim();
  if (!value) return [];
  return [{ axis: featureAxis(raw.trim()), value, source: 'ml_hint' }];
}

function featureAxis(value: string): ScopeRequirement['axis'] {
  const [prefix, term] = value.includes(':') ? value.split(':', 2) : ['', value]
  if (prefix === 'mnemonic') return 'mnemonic'
  if (prefix === 'measurement') return 'measurement'
  // Mnemonics are UPPER_SNAKE (GR, GR_1, NPHI); measurements are
  // lower_snake (gamma_ray, caliper, sp). The old "_" test called GR_1 a
  // measurement, which then matched nothing.
  if (term === term.toUpperCase()) return 'mnemonic'
  if (term === term.toLowerCase()) return 'measurement'
  return term.includes('_') ? 'measurement' : 'mnemonic'
}

function req(axis: ScopeRequirement['axis'], value: string): ScopeRequirement {
  return { axis, value, source: 'user_node_hint' }
}

function configuredFeatureRequirements(config: Record<string, unknown>): ScopeRequirement[] {
  const raw = config.featureMeasurements
  if (typeof raw !== 'string') return []
  return raw.split(',').map((item) => item.trim()).filter(Boolean).map((value) => {
    const term = value.includes(':') ? value.split(':', 2)[1] : value
    return { axis: featureAxis(value), value: term, source: 'ml_hint' }
  })
}
