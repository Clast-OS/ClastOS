import { Play, Save } from 'lucide-react'
import { useMemo, useState } from 'react'
import { runAndPersistUserNode, runUserNode } from './api'
import { formatUserNodeRunResult } from './formatUserNodeRunResult'
import { refreshProjectBrowserAfterUserNodePersist } from './userNodeProjectRefresh'
import { UserNodeJsonBox } from './UserNodeJsonBox'
import { UserNodeRunOutput } from './UserNodeRunOutput'
import type { UserNodeRecord, UserNodeRunResult } from './types'

interface Props {
  node: UserNodeRecord
}

const pretty = (value: unknown) => JSON.stringify(value, null, 2)

export function UserNodeRunPanel({ node }: Props) {
  const defaults = useMemo(() => Object.fromEntries(node.params.map((p) => [p.id, p.default ?? null])), [node.params])
  const [context, setContext] = useState('{\n  "unit_system": "m"\n}')
  const [inputs, setInputs] = useState('{\n}')
  const [params, setParams] = useState(pretty(defaults))
  const [outputConfig, setOutputConfig] = useState('{\n  "target": "parent",\n  "suffix": "",\n  "onConflict": "overwrite"\n}')
  const [result, setResult] = useState<UserNodeRunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const text = result ? formatUserNodeRunResult(result) : null
  const tone = result?.traceback || result?.validation_errors.length ? 'error' : undefined

  const submit = async (persist: boolean) => {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const payload = {
        context: JSON.parse(context) as Record<string, unknown>,
        inputs: JSON.parse(inputs) as Record<string, unknown>,
        params: JSON.parse(params) as Record<string, unknown>,
      }
      const request = persist ? { ...payload, outputConfig: JSON.parse(outputConfig) as Record<string, unknown> } : payload
      const next = await (persist ? runAndPersistUserNode(node.id, request) : runUserNode(node.id, request))
      setResult(next)
      if (persist) refreshProjectBrowserAfterUserNodePersist(next)
    } catch (err) {
      setError(err instanceof SyntaxError ? 'JSON is not valid.' : err instanceof Error ? err.message : 'Run failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 space-y-3 border-t border-borderColor pt-3">
      <div className="grid gap-3 md:grid-cols-4">
        <UserNodeJsonBox label="Context" value={context} onChange={setContext} />
        <UserNodeJsonBox label="Inputs" value={inputs} onChange={setInputs} />
        <UserNodeJsonBox label="Params" value={params} onChange={setParams} />
        <UserNodeJsonBox label="Output Config" value={outputConfig} onChange={setOutputConfig} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void submit(false)} className="flex items-center gap-2 rounded-[6px] bg-agent px-3 py-2 text-sm text-white disabled:opacity-50">
          <Play className="h-4 w-4" />{busy ? 'Running' : 'Run'}
        </button>
        <button type="button" disabled={busy} onClick={() => void submit(true)} className="flex items-center gap-2 rounded-[6px] border border-borderColor px-3 py-2 text-sm text-text-primary hover:bg-elevated disabled:opacity-50">
          <Save className="h-4 w-4" />Run & Save
        </button>
      </div>
      {error && <p className="text-sm text-red-300">{error}</p>}
      {text && <UserNodeRunOutput value={text} tone={tone} />}
    </div>
  )
}
