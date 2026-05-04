import { useMemo, useState } from 'react'
import { runScopedAndPersistUserNode, runScopedUserNode } from './api'
import { formatUserNodeRunResult } from './formatUserNodeRunResult'
import { UserNodeOraclePicker } from './UserNodeOraclePicker'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'
import { useUserNodeOracle } from './useUserNodeOracle'
import { UserNodeRunControls } from './UserNodeRunControls'
import { useUserNodeEditorStore } from './userNodeEditorStore'
import type { UserNodeEditorDraft } from './userNodeEditorDraft'

interface Props { draft: UserNodeEditorDraft }

const outputConfig = { target: 'parent', suffix: '', onConflict: 'overwrite' }

export function UserNodeEditorRunPanel({ draft }: Props) {
  const oracle = useUserNodeOracle(draft)
  const setLastRunOutput = useUserNodeEditorStore((state) => state.setLastRunOutput)
  const params = useMemo(() => Object.fromEntries(draft.params.map((p) => [p.id, p.default ?? null])), [draft.params])
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const [saving, setSaving] = useState(false)
  const submit = async (persist: boolean) => {
    if (!oracle.scope || oracle.scope.resolved.length === 0) return
    setRunning(!persist)
    setSaving(persist)
    setError(null)
    setLastRunOutput(null)
    try {
      const next = persist
        ? await runScopedAndPersistUserNode(draft.id, { scope: oracle.scope, params, outputConfig })
        : await runScopedUserNode(draft.id, { scope: oracle.scope, params })
      setLastRunOutput(formatUserNodeRunResult(next), next.traceback || next.validation_errors.length ? 'error' : 'result')
      if (persist) refreshProjectBrowserAfterUserNodePersist(next)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Run failed.'
      setError(message)
      setLastRunOutput(message, 'error')
    } finally {
      setRunning(false)
      setSaving(false)
    }
  }
  const disabled = !draft.id || !oracle.scope || oracle.scope.resolved.length === 0 ||
    oracle.loading || running || saving || oracle.readiness.status === 'blocked'
  return (
    <section className="space-y-3 rounded-[6px] border border-borderColor bg-base p-3">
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
    </section>
  )
}
