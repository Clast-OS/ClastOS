import { useShallow } from 'zustand/react/shallow'
import { UserNodeEditorRunPanel } from './UserNodeEditorRunPanel'
import { UserNodeMetadataProperties } from './UserNodeMetadataProperties'
import { useUserNodeEditorStore } from './userNodeEditorStore'

const tabClass = (active: boolean) =>
  `rounded-[6px] px-3 py-2 text-sm ${active ? 'bg-elevated text-white' : 'text-text-secondary hover:bg-elevated'}`

export function UserNodePropertiesPanel() {
  const { active, draft, setActive } = useUserNodeEditorStore(
    useShallow((state) => ({
      active: state.activePropertiesTab,
      draft: state.draft,
      setActive: state.setActivePropertiesTab,
    })),
  )
  if (!draft) {
    return <div className="p-4 text-center text-xs text-slate-600">Create or edit a user node to see its properties.</div>
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-borderColor p-3">
        <button type="button" onClick={() => setActive('contract')} className={tabClass(active === 'contract')}>Contract</button>
        <button type="button" onClick={() => setActive('scope')} className={tabClass(active === 'scope')}>Scope Oracle</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {active === 'contract' ? <UserNodeMetadataProperties /> : <UserNodeEditorRunPanel draft={draft} />}
      </div>
    </div>
  )
}
