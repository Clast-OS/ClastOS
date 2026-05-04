import { useShallow } from 'zustand/react/shallow'
import { SourceCodeEditor } from './SourceCodeEditor'
import { useUserNodeEditorStore } from './userNodeEditorStore'
import type { UserNodeSourcePayload } from './userNodeEditorDraft'

interface Props {
  value: UserNodeSourcePayload
  onChange: (value: UserNodeSourcePayload) => void
}

const editorClass = 'h-[min(34vh,380px)] min-h-[220px] w-full'
const tabClass = (active: boolean) =>
  `rounded-[6px] px-3 py-2 text-sm ${active ? 'bg-elevated text-white' : 'text-text-secondary hover:bg-surface'}`

export function UserNodeSourceEditors({ value, onChange }: Props) {
  const { active, setActive } = useUserNodeEditorStore(
    useShallow((state) => ({ active: state.activeSourceTab, setActive: state.setActiveSourceTab })),
  )
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center gap-2 border-b border-borderColor pb-2">
        <button type="button" onClick={() => setActive('python')} className={tabClass(active === 'python')}>Python</button>
        <button type="button" onClick={() => setActive('wiki')} className={tabClass(active === 'wiki')}>Wiki Markdown</button>
      </div>
      {active === 'python' ? (
        <SourceCodeEditor
          label="Python source"
          language="python"
          value={value.python_source ?? ''}
          onChange={(python_source) => onChange({ ...value, python_source })}
          tabSize={4}
          className={editorClass}
        />
      ) : (
        <SourceCodeEditor
          label="Wiki Markdown source"
          language="markdown"
          value={value.wiki_source ?? ''}
          onChange={(wiki_source) => onChange({ ...value, wiki_source })}
          tabSize={2}
          className={editorClass}
        />
      )}
    </div>
  )
}
