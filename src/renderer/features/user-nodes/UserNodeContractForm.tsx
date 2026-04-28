import { Save, X } from 'lucide-react'
import { useState } from 'react'
import { saveProjectUserNode } from './api'
import type { UserNodeContractPayload, UserNodeRecord } from './types'
import { UserNodeIoRows } from './UserNodeIoRows'
import { UserNodeParamRows } from './UserNodeParamRows'
import { UserNodeSourceEditors } from './UserNodeSourceEditors'
import { UserNodeTextField } from './UserNodeTextField'
import { asPermission } from './userNodeContractDraft'
import type { UserNodeEditorDraft } from './userNodeEditorDraft'

interface Props {
  initial: UserNodeEditorDraft
  onCancel: () => void
  onSaved: (node: UserNodeRecord) => void
}

const setField = (
  draft: UserNodeContractPayload,
  key: keyof UserNodeContractPayload,
  value: unknown,
) => ({ ...draft, [key]: value })

export function UserNodeContractForm({ initial, onCancel, onSaved }: Props) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const update = (key: keyof UserNodeContractPayload, value: unknown) => setDraft((current) => setField(current, key, value))
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      onSaved(await saveProjectUserNode({ ...draft, wiki_page_path: draft.wiki_page_path || null }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-3 rounded-[6px] border border-[#30363D] p-3">
      <div className="grid gap-3 md:grid-cols-2">
        <UserNodeTextField label="Id" value={draft.id} onChange={(value) => update('id', value)} />
        <UserNodeTextField label="Name" value={draft.name} onChange={(value) => update('name', value)} />
        <UserNodeTextField label="Version" value={draft.version} onChange={(value) => update('version', value)} />
        <UserNodeTextField label="Category" value={draft.category} onChange={(value) => update('category', value)} />
        <UserNodeTextField label="Python path" value={draft.python_path} onChange={(value) => update('python_path', value)} />
        <UserNodeTextField label="Wiki path" value={draft.wiki_page_path ?? ''} onChange={(value) => update('wiki_page_path', value)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-[#CBD5E1]">
          <input type="checkbox" checked={draft.active} onChange={(event) => update('active', event.target.checked)} />
          Active
        </label>
        <select value={draft.agent_execution_permission} onChange={(event) => update('agent_execution_permission', asPermission(event.target.value))} className="rounded-[6px] border border-[#30363D] bg-[#0D1117] px-2 py-2 text-sm text-white">
          <option value="prepare_only">Prepare only</option>
          <option value="run_with_approval">Run with approval</option>
          <option value="auto_run">Auto-run</option>
        </select>
      </div>
      <UserNodeIoRows kind="inputs" rows={draft.inputs} onChange={(rows) => update('inputs', rows)} />
      <UserNodeIoRows kind="outputs" rows={draft.outputs} onChange={(rows) => update('outputs', rows)} />
      <UserNodeParamRows rows={draft.params} onChange={(rows) => update('params', rows)} />
      <UserNodeSourceEditors value={draft} onChange={(value) => setDraft((current) => ({ ...current, ...value }))} />
      {error && <p className="text-sm text-red-300">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-[6px] border border-[#30363D] p-2 text-[#94A3B8] hover:bg-[#1E2530]"><X className="h-4 w-4" /></button>
        <button type="button" disabled={busy} onClick={() => void save()} title="Save contract" className="flex items-center gap-2 rounded-[6px] bg-[#8B5CF6] px-3 py-2 text-sm text-white disabled:opacity-50"><Save className="h-4 w-4" />Save</button>
      </div>
    </div>
  )
}
