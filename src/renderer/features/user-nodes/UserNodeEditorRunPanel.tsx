import { useMemo, useState } from 'react'
import { runScopedAndPersistUserNode, runScopedUserNode } from './api'
import type { UserNodeRunResult } from './types'
import { UserNodeOraclePicker } from './UserNodeOraclePicker'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'
import { useUserNodeOracle } from './useUserNodeOracle'
import { UserNodeRunControls } from './UserNodeRunControls'
import { UserNodeRunOutput } from './UserNodeRunOutput'
import type { UserNodeEditorDraft } from './userNodeEditorDraft'

interface Props { draft: UserNodeEditorDraft }

const outputConfig = { target: 'parent', suffix: '', onConflict: 'overwrite' }

export function UserNodeEditorRunPanel({ draft }: Props) {
  const oracle = useUserNodeOracle(draft)
  const params = useMemo(() => Object.fromEntries(draft.params.map((p) => [p.id, p.default ?? null])), [draft.params])
  const [result, setResult] = useState<UserNodeRunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [saving, setSaving] = useState(false)
  const submit = async (persist: boolean) => {
    if (!oracle.scope || oracle.scope.resolved.length === 0) return
    setRunning(!persist)
    setSaving(persist)
    setResult(null)
    setError(null)
    try {
      const next = persist
        ? await runScopedAndPersistUserNode(draft.id, { scope: oracle.scope, params, outputConfig })
        : await runScopedUserNode(draft.id, { scope: oracle.scope, params })
      setResult(next)
      if (persist) refreshProjectBrowserAfterUserNodePersist(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Run failed.')
    } finally {
      setRunning(false)
      setSaving(false)
    }
  }
  const disabled = !draft.id || !oracle.scope || oracle.scope.resolved.length === 0 ||
    oracle.loading || running || saving || oracle.readiness.status === 'blocked'
  return (
    <section className="space-y-3 rounded-[6px] border border-[#30363D] bg-[#0D1117] p-3">
      <UserNodeOraclePicker oracle={oracle} />
      <UserNodeRunControls
        disabled={disabled}
        loading={oracle.loading}
        projectId={oracle.activeProjectId}
        requirementCount={oracle.requirements.length}
        running={running}
        saving={saving}
        summary={oracle.scope?.summary}
        onRefresh={() => void oracle.refresh()}
        onRun={() => void submit(false)}
        onSave={() => void submit(true)}
      />
      {(error || oracle.error) && <p className="text-sm text-red-300">{error ?? oracle.error}</p>}
      {result?.traceback && <UserNodeRunOutput tone="error" value={result.traceback} />}
      {result && <UserNodeRunOutput value={JSON.stringify(result, null, 2)} />}
    </section>
  )
}
