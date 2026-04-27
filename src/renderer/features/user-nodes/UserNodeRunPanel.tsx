import { Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { runUserNode } from './api'
import type { UserNodeRecord, UserNodeRunResult } from './types'
import { UserNodeJsonBox } from './UserNodeJsonBox'

interface Props {
  node: UserNodeRecord
}

const pretty = (value: unknown) => JSON.stringify(value, null, 2)

export function UserNodeRunPanel({ node }: Props) {
  const defaults = useMemo(() => Object.fromEntries(node.params.map((p) => [p.id, p.default ?? null])), [node.params])
  const [context, setContext] = useState('{\n  "unit_system": "m"\n}')
  const [inputs, setInputs] = useState('{\n}')
  const [params, setParams] = useState(pretty(defaults))
  const [result, setResult] = useState<UserNodeRunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const payload = {
        context: JSON.parse(context) as Record<string, unknown>,
        inputs: JSON.parse(inputs) as Record<string, unknown>,
        params: JSON.parse(params) as Record<string, unknown>,
      }
      setResult(await runUserNode(node.id, payload))
    } catch (err) {
      setError(err instanceof SyntaxError ? 'JSON is not valid.' : err instanceof Error ? err.message : 'Run failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 space-y-3 border-t border-[#30363D] pt-3">
      <div className="grid gap-3 md:grid-cols-3">
        <UserNodeJsonBox label="Context" value={context} onChange={setContext} />
        <UserNodeJsonBox label="Inputs" value={inputs} onChange={setInputs} />
        <UserNodeJsonBox label="Params" value={params} onChange={setParams} />
      </div>
      <button type="button" disabled={busy} onClick={() => void submit()} className="flex items-center gap-2 rounded-[6px] bg-[#8B5CF6] px-3 py-2 text-sm text-white disabled:opacity-50">
        <Play className="h-4 w-4" />
        {busy ? 'Running' : 'Run'}
      </button>
      {error && <p className="text-sm text-red-300">{error}</p>}
      {result && <pre className="max-h-64 overflow-auto rounded-[6px] bg-[#0D1117] p-3 font-jetbrains text-xs text-[#CBD5E1]">{pretty(result)}</pre>}
    </div>
  )
}
