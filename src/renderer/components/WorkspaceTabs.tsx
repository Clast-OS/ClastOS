import { useState } from 'react'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { Plus, LayoutGrid } from 'lucide-react'

export default function WorkspaceTabs() {
  const workspaces = useWorkspaceStore((s) => s.workspaces)
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId)
  const createWorkspace = useWorkspaceStore((s) => s.createWorkspace)
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace)
  const deleteWorkspace = useWorkspaceStore((s) => s.deleteWorkspace)
  const renameWorkspace = useWorkspaceStore((s) => s.renameWorkspace)

  const [editingId, setEditingId] = useState<string | null>(null)

  const handleAdd = () => {
    const n = workspaces.length + 1
    createWorkspace(`Pane ${n}`)
  }

  return (
    <div className="flex items-center gap-0 h-[36px] px-2 bg-[#0B0F14]">
      {workspaces.map(ws => (
        <div
          key={ws.id}
          onClick={() => setActiveWorkspace(ws.id)}
          onDoubleClick={() => setEditingId(ws.id)}
          className={`flex items-center gap-1.5 px-3 h-full text-[12px] font-semibold cursor-pointer border-b-[2px] transition-colors ${
            ws.id === activeWorkspaceId
              ? 'text-text-primary border-accentColor bg-[#141922]'
              : 'text-text-disabled border-transparent hover:text-text-secondary hover:bg-[#11161E]'
          }`}
        >
          <LayoutGrid size={11} className="text-text-muted shrink-0" />
          {editingId === ws.id ? (
            <input
              autoFocus
              defaultValue={ws.name}
              onBlur={(e) => {
                renameWorkspace(ws.id, e.target.value || ws.name)
                setEditingId(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  renameWorkspace(ws.id, (e.target as HTMLInputElement).value || ws.name)
                  setEditingId(null)
                }
              }}
              className="bg-transparent text-text-primary outline-none w-24"
            />
          ) : (
            <span className="flex items-center gap-1">
              {ws.name}
              {workspaces.length > 1 && (
                <button
                  onClick={(e) => { e.stopPropagation(); deleteWorkspace(ws.id) }}
                  className="text-text-disabled hover:text-text-primary ml-0.5 text-[10px]"
                >
                  ×
                </button>
              )}
            </span>
          )}
        </div>
      ))}
      <button onClick={handleAdd} className="px-1.5 h-full flex items-center text-text-disabled hover:text-text-secondary transition-colors" title="New pane">
        <Plus size={13} />
      </button>
    </div>
  )
}
