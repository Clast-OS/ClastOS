// Inventory intent — the user's declared scope for archive inventory and load.
// Mirrors backend/services/intents/models.py. An intent narrows what the agent
// looks at; it never performs work.

export type IntentAction = 'report' | 'stage' | 'load'
export type IntentTargetKind = 'measurement' | 'log_family' | 'evidence_topic'
export type IntentMatchMode = 'all' | 'any'

export interface IntentTarget {
  kind: IntentTargetKind
  codes: string[]
  match: IntentMatchMode
  label?: string
}

export interface IntentSources {
  root: string
  asset_kinds: string[]
  extensions: string[]
  exclude_extensions: string[]
}

export interface IntentScope {
  wells: string[]
}

export interface IntentConstraints {
  min_valid_pct: number | null
  depth_from: number | null
  depth_to: number | null
}

export interface IntentSpec {
  id: string
  name: string
  description: string
  action: IntentAction
  on_shortfall: 'partial_load' | 'exclude'
  sources: IntentSources
  scope: IntentScope
  targets: IntentTarget[]
  constraints: IntentConstraints
}

export interface IntentSummary {
  id: string
  name: string
  description: string
  action: IntentAction
  on_shortfall: 'partial_load' | 'exclude'
  scope: IntentScope
  target_summary: { kind: IntentTargetKind; codes: string[]; match: IntentMatchMode; label: string }[]
  source_summary: Omit<IntentSources, 'root'> & { root: string }
  scope_origin: 'seed' | 'project'
  path: string
}

export interface IntentPlanWell {
  well: string
  measurements: string[]
  measurement_count: number
  unmapped_mnemonic_count: number
  source_formats: Record<string, number>
  contributing_files: number
  special_logs: string[]
  log_tools: string[]
  has_core: boolean
  has_tops: boolean
  depth: { from: number | null; to: number | null; unit: string | null }
}

export interface IntentPlanMeasurement {
  measurement: string
  match: IntentMatchMode
  well: string
  pwls_name: string | null
  mnemonics: string[]
  units_observed: string[]
  formats: string[]
  curves: number
  files: number
  depth: { unit: string; from: number | null; to: number | null }[]
  mapping_status: string[]
}

export interface IntentPlanLogFamily {
  log_family: string
  match: IntentMatchMode
  well: string
  evidence: string[]
  tools: string[]
  files: number
  depth: Record<string, unknown>
}

export interface IntentPlanEvidence {
  path: string
  well: string
  topics: string[]
  probe_status: string | null
  size_bytes: number | null
  staged: boolean
}

export interface IntentPlan {
  status: 'ready' | 'blocked' | 'not_found'
  intent: {
    id: string
    name: string
    action: IntentAction
    on_shortfall: 'partial_load' | 'exclude'
    root?: string
    scope?: IntentScope
    targets?: IntentTarget[]
  }
  blockers: string[]
  notes: string[]
  summary: {
    action: IntentAction
    on_shortfall: 'partial_load' | 'exclude'
    wells_matched: number
    wells_with_shortfall: number
    wells_in_exceptions: number
    measurements_matched: number
    log_families_matched: number
    evidence_candidates: number
    files_selected: number
    curves_selected: number
    writes_to_project: boolean
  }
  wells: IntentPlanWell[]
  measurements: IntentPlanMeasurement[]
  log_families: IntentPlanLogFamily[]
  evidence: IntentPlanEvidence[]
  unresolved_mnemonics: { well: string; mnemonic: string }[]
  shortfalls: { well: string; missing: string[] }[]
  exceptions: {
    well: string
    reason: string
    available_measurements: number
    available_log_families: string[]
    unmapped_mnemonics: string[]
    file_count: number
  }[]
}

export interface IntentVocabularyOption {
  value: string
  label: string
  hint?: string
}

export interface IntentMeasurementOption {
  code: string
  label: string
  wells: number | null
}

export interface IntentVocabulary {
  actions: IntentVocabularyOption[]
  match_modes: IntentVocabularyOption[]
  asset_kinds: IntentVocabularyOption[]
  log_families: { id: string; label: string; keywords: string[]; exact_tokens: string[] }[]
  evidence_topics: IntentVocabularyOption[]
  archive_measurements: IntentMeasurementOption[]
  curated_measurements: IntentMeasurementOption[]
}

export interface IntentListResponse {
  intents: IntentSummary[]
  active: { id: string; name: string; action: IntentAction; scope: string; path: string } | null
  unreadable: { path: string; scope: string }[]
}

export const EMPTY_SOURCES: IntentSources = {
  root: '',
  asset_kinds: [],
  extensions: [],
  exclude_extensions: [],
}

export const EMPTY_CONSTRAINTS: IntentConstraints = {
  min_valid_pct: null,
  depth_from: null,
  depth_to: null,
}

/** A blank intent the editor starts from, so the form always has a valid shape. */
export function newIntentDraft(): IntentSpec {
  return {
    id: '',
    name: '',
    description: '',
    action: 'report',
    on_shortfall: 'partial_load',
    sources: { ...EMPTY_SOURCES },
    scope: { wells: ['all'] },
    targets: [{ kind: 'measurement', codes: [], match: 'any', label: '' }],
    constraints: { ...EMPTY_CONSTRAINTS },
  }
}
