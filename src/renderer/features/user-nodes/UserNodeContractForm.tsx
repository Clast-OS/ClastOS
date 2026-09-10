import { Save, X } from 'lucide-react'
import { useState } from 'react'
import { saveProjectUserNode } from './api'
import type { UserNodeContractPayload, UserNodeRecord } from './types'
import { UserNodeEditorOutputPanel } from './UserNodeEditorOutputPanel'
import { UserNodeIoRows } from './UserNodeIoRows'
import { UserNodeParamRows } from './UserNodeParamRows'
import { UserNodeSourceEditors } from './UserNodeSourceEditors'
import { UserNodeTextField } from './UserNodeTextField'
import { asPermission } from './userNodeContractDraft'
import type { UserNodeEditorDraft } from './userNodeEditorDraft'
import { usePropertiesStore } from '../../stores/propertiesStore'

interface Props {
  draft: UserNodeEditorDraft
  onCancel: () => void
  onChange: (draft: UserNodeEditorDraft) => void
  onSaved: (node: UserNodeRecord) => void
}

const setField = (
  draft: UserNodeContractPayload,
  key: keyof UserNodeContractPayload,
  value: unknown,
) => ({ ...draft, [key]: value }) as UserNodeEditorDraft

export function UserNodeContractForm({ draft, onCancel, onChange, onSaved }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const setContext = usePropertiesStore((state) => state.setContext)
  const update = (key: keyof UserNodeContractPayload, value: unknown) => onChange(setField(draft, key, value))
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      onSaved(await saveProjectUserNode({
        ...draft,
        category: draft.category.trim() || 'User',
        wiki_page_path: draft.wiki_page_path || null,
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="space-y-2.5 rounded-[6px] border border-borderColor p-3 pr-2"
      onFocusCapture={() => setContext({ type: 'user_nodes' })}
      onPointerDownCapture={() => setContext({ type: 'user_nodes' })}
    >
      <div className="flex flex-wrap items-center justify-end gap-2.5 border-b border-borderColor pb-2.5">
        <label className="mr-auto flex items-center gap-2 text-sm text-text-primary">
          <input type="checkbox" checked={draft.active} onChange={(event) => update('active', event.target.checked)} />
          Active
        </label>
        <select value={draft.agent_execution_permission} onChange={(event) => update('agent_execution_permission', asPermission(event.target.value))} className="rounded-[6px] border border-borderColor bg-base px-2 py-2 text-sm text-white">
          <option value="prepare_only">Prepare only</option>
          <option value="run_with_approval">Run with approval</option>
          <option value="auto_run">Auto-run</option>
        </select>
        <button type="button" onClick={onCancel} title="Close editor" className="rounded-[6px] border border-borderColor p-2 text-text-secondary hover:bg-elevated">
          <X className="h-4 w-4" />
        </button>
        <button type="button" disabled={busy} onClick={() => void save()} title="Save contract" className="flex items-center gap-2 rounded-[6px] bg-agent px-3 py-2 text-sm text-white disabled:opacity-50">
          <Save className="h-4 w-4" />Save
        </button>
      </div>
      <UserNodeTextField
        label="Palette category"
        value={draft.category}
        onChange={(category) => update('category', category)}
      />
      <UserNodeIoRows kind="inputs" rows={draft.inputs} onChange={(rows) => update('inputs', rows)} />
      <UserNodeIoRows kind="outputs" rows={draft.outputs} onChange={(rows) => update('outputs', rows)} />
      <UserNodeParamRows rows={draft.params} inputs={draft.inputs} onChange={(rows) => update('params', rows)} />
      <div className="space-y-3">
        <UserNodeSourceEditors value={draft} onChange={(value) => onChange({ ...draft, ...value })} />
        <UserNodeEditorOutputPanel />
      </div>
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  )
}
