import { useShallow } from 'zustand/react/shallow'
import { UserNodeTextField } from './UserNodeTextField'
import { useUserNodeEditorStore } from './userNodeEditorStore'
import type { UserNodeEditorDraft } from './userNodeEditorDraft'

const fields: Array<[keyof UserNodeEditorDraft, string]> = [
  ['id', 'Id'],
  ['name', 'Name'],
  ['version', 'Version'],
  ['category', 'Palette category'],
  ['python_path', 'Python path'],
  ['wiki_page_path', 'Wiki path'],
]

export function UserNodeMetadataProperties() {
  const { draft, setDraft } = useUserNodeEditorStore(
    useShallow((state) => ({ draft: state.draft, setDraft: state.setDraft })),
  )
  if (!draft) {
    return (
      <div className="p-4 text-center text-xs text-slate-600">
        Create or edit a user node to see contract metadata.
      </div>
    )
  }
  const update = (key: keyof UserNodeEditorDraft, value: string) =>
    setDraft({ ...draft, [key]: value })
  return (
    <div className="h-full space-y-3 overflow-y-auto p-3">
      <div className="border-b border-borderColor pb-2">
        <h3 className="text-sm font-semibold text-white">Contract</h3>
        <p className="mt-1 text-xs text-text-muted">User node metadata</p>
      </div>
      {fields.map(([key, label]) => (
        <UserNodeTextField
          key={key}
          label={label}
          value={String(draft[key] ?? '')}
          onChange={(value) => update(key, value)}
        />
      ))}
    </div>
  )
}
