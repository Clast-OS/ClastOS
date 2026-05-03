import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchBackendJson } from '../../lib/backendJson'
import { useProjectStore } from '../../shared/stores/projectStore'
import type { OracleUniverse } from '../../workflow/contracts/scopeV1'
import { mergeUniverses } from '../../workflow/components/scopeUniverseMerge'
import { runScopedUserNode } from './api'
import type { UserNodeRunResult } from './types'
import { UserNodeRunControls } from './UserNodeRunControls'
import { UserNodeRunOutput } from './UserNodeRunOutput'
import { buildUserNodeScope, requirementsFromInputs } from './userNodeTestScope'
import type { UserNodeEditorDraft } from './userNodeEditorDraft'
interface Props { draft: UserNodeEditorDraft }
export function UserNodeEditorRunPanel({ draft }: Props) {
  const activeProjectId = useProjectStore((state) => state.activeProject?.project_id)
  const requirements = useMemo(() => requirementsFromInputs(draft.inputs), [draft.inputs])
  const params = useMemo(() => Object.fromEntries(draft.params.map((p) => [p.id, p.default ?? null])), [draft.params])
  const [scope, setScope] = useState<ReturnType<typeof buildUserNodeScope>>(null)
  const [result, setResult] = useState<UserNodeRunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [running, setRunning] = useState(false)
  const refreshScope = useCallback(async () => {
    if (!activeProjectId || requirements.length === 0) {
      setScope(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const universes = await Promise.all(requirements.map((requirement) => (
        fetchBackendJson<OracleUniverse>('/workflow/scope/oracle', {
          method: 'POST',
          body: JSON.stringify({ project_id: activeProjectId, requirement }),
        })
      )))
      setScope(buildUserNodeScope(mergeUniverses(universes), requirements))
    } catch (err) {
      setScope(null)
      setError(err instanceof Error ? err.message : 'Scope lookup failed.')
    } finally {
      setLoading(false)
    }
  }, [activeProjectId, requirements])

  useEffect(() => { void refreshScope() }, [refreshScope])

  const run = async () => {
    if (!scope || scope.resolved.length === 0) return
    setRunning(true)
    setResult(null)
    setError(null)
    try {
      setResult(await runScopedUserNode(draft.id, { scope, params }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Run failed.')
    } finally {
      setRunning(false)
    }
  }

  const disabled = !draft.id || !scope || scope.resolved.length === 0 || loading || running
  return (
    <section className="space-y-2 rounded-[6px] border border-[#30363D] bg-[#0D1117] p-3">
      <UserNodeRunControls
        disabled={disabled}
        loading={loading}
        projectId={activeProjectId}
        requirementCount={requirements.length}
        running={running}
        summary={scope?.summary}
        onRefresh={() => void refreshScope()}
        onRun={() => void run()}
      />
      {error && <p className="text-sm text-red-300">{error}</p>}
      {result?.traceback && <UserNodeRunOutput tone="error" value={result.traceback} />}
      {result && <UserNodeRunOutput value={JSON.stringify(result, null, 2)} />}
    </section>
  )
}
