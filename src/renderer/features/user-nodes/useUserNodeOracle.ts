import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchBackendJson } from '../../lib/backendJson'
import { useProjectStore } from '../../shared/stores/projectStore'
import type { OracleUniverse, ScopeSelection } from '../workflow/editor/contracts/scopeV1'
import { useScopeOracleSelectors } from '../workflow/editor/components/useScopeOracleSelectors'
import { mergeUniverses } from '../workflow/editor/components/scopeUniverseMerge'
import { buildUserNodeScope, requirementsFromInputs } from './userNodeTestScope'
import type { UserNodeEditorDraft } from './userNodeEditorDraft'

const EMPTY_SELECTION: ScopeSelection = {
  well_ids: [],
  dataset_name_filter: [],
  curve_name_filter: [],
  interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
}

export function useUserNodeOracle(draft: UserNodeEditorDraft) {
  const activeProjectId = useProjectStore((state) => state.activeProject?.project_id)
  const requirements = useMemo(() => requirementsFromInputs(draft.inputs), [draft.inputs])
  const [universe, setUniverse] = useState<OracleUniverse | null>(null)
  const [selection, setSelection] = useState<ScopeSelection>(EMPTY_SELECTION)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const requirement = requirements[0] ?? null
  const selectors = useScopeOracleSelectors(universe, selection, requirement)
  const scope = useMemo(
    () => buildUserNodeScope(universe, requirements, selection, selectors.readiness),
    [requirements, selection, selectors.readiness, universe],
  )
  const refresh = useCallback(async () => {
    if (!activeProjectId || requirements.length === 0) {
      setUniverse(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const items = await Promise.all(requirements.map((req) => (
        fetchBackendJson<OracleUniverse>('/workflow/scope/oracle', {
          method: 'POST',
          body: JSON.stringify({ project_id: activeProjectId, requirement: req }),
        })
      )))
      setUniverse(mergeUniverses(items))
    } catch (err) {
      setUniverse(null)
      setError(err instanceof Error ? err.message : 'Scope lookup failed.')
    } finally {
      setLoading(false)
    }
  }, [activeProjectId, requirements])
  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    if (!universe || !isEmpty(selection)) return
    setSelection({
      well_ids: universe.wells.filter((item) => item.satisfies_requirement).map((item) => item.well_id),
      dataset_name_filter: universe.dataset_groups.filter((item) => item.satisfies_requirement).map((item) => item.dataset_name),
      curve_name_filter: universe.curve_groups.filter((item) => item.satisfies_requirement).map((item) => item.curve_name),
      interval: EMPTY_SELECTION.interval,
    })
  }, [selection, universe])
  const wellNames = useMemo(() => Object.fromEntries(
    universe?.wells.map((well) => [well.well_id, well.well_name]) ?? [],
  ), [universe])
  return { activeProjectId, error, loading, refresh, requirements, scope, selection, setSelection, universe, wellNames, ...selectors }
}

function isEmpty(selection: ScopeSelection) {
  return selection.well_ids.length === 0 &&
    selection.dataset_name_filter.length === 0 &&
    selection.curve_name_filter.length === 0
}
