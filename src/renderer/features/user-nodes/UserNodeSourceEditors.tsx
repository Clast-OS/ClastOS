import type { UserNodeSourcePayload } from './userNodeEditorDraft'

interface Props {
  value: UserNodeSourcePayload
  onChange: (value: UserNodeSourcePayload) => void
}

export function UserNodeSourceEditors({ value, onChange }: Props) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <label className="space-y-1">
        <span className="text-xs font-medium text-[#CBD5E1]">Python</span>
        <textarea
          value={value.python_source ?? ''}
          onChange={(event) => onChange({ ...value, python_source: event.target.value })}
          spellCheck={false}
          className="h-64 w-full resize-y rounded-[6px] border border-[#30363D] bg-[#0D1117] p-3 font-jetbrains text-xs leading-5 text-white outline-none focus:border-[#8B5CF6]"
        />
      </label>
      <label className="space-y-1">
        <span className="text-xs font-medium text-[#CBD5E1]">Wiki Markdown</span>
        <textarea
          value={value.wiki_source ?? ''}
          onChange={(event) => onChange({ ...value, wiki_source: event.target.value })}
          spellCheck={false}
          className="h-64 w-full resize-y rounded-[6px] border border-[#30363D] bg-[#0D1117] p-3 font-jetbrains text-xs leading-5 text-white outline-none focus:border-[#8B5CF6]"
        />
      </label>
    </div>
  )
}
