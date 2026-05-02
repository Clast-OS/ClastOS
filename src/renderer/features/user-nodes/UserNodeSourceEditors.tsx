import { SourceCodeEditor } from './SourceCodeEditor'
import type { UserNodeSourcePayload } from './userNodeEditorDraft'

interface Props {
  value: UserNodeSourcePayload
  onChange: (value: UserNodeSourcePayload) => void
}

export function UserNodeSourceEditors({ value, onChange }: Props) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="space-y-1">
        <span className="text-xs font-medium text-[#CBD5E1]">Python</span>
        <SourceCodeEditor
          label="Python source"
          language="python"
          value={value.python_source ?? ''}
          onChange={(python_source) => onChange({ ...value, python_source })}
          tabSize={4}
        />
      </div>
      <div className="space-y-1">
        <span className="text-xs font-medium text-[#CBD5E1]">Wiki Markdown</span>
        <SourceCodeEditor
          label="Wiki Markdown source"
          language="markdown"
          value={value.wiki_source ?? ''}
          onChange={(wiki_source) => onChange({ ...value, wiki_source })}
          tabSize={2}
        />
      </div>
    </div>
  )
}
