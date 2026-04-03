import { useState } from 'react'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { Plus } from 'lucide-react'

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
    createWorkspace(`Workspace ${n}`)
  }

  return (
    <div className="flex items-center gap-0 h-[40px]">
      {workspaces.map(ws => (
        <div
          key={ws.id}
          onClick={() => setActiveWorkspace(ws.id)}
          onDoubleClick={() => setEditingId(ws.id)}
          className={`px-3 h-full flex items-center text-[13px] font-medium cursor-pointer border-b-2 transition-colors ${
            ws.id === activeWorkspaceId
              ? 'text-[#E2E8F0] border-[#3B82F6]'
              : 'text-[#64748B] border-transparent hover:text-[#94A3B8]'
          }`}
        >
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
              className="bg-transparent text-[#E2E8F0] outline-none w-24"
            />
          ) : (
            <span className="flex items-center gap-1">
              {ws.name}
              {workspaces.length > 1 && (
                <button
                  onClick={(e) => { e.stopPropagation(); deleteWorkspace(ws.id) }}
                  className="text-[#475569] hover:text-[#E2E8F0] ml-1 text-xs"
                >
                  ×
                </button>
              )}
            </span>
          )}
        </div>
      ))}
      <button onClick={handleAdd} className="px-2 h-full flex items-center text-[#64748B] hover:text-[#94A3B8] transition-colors" title="New workspace">
        <Plus size={14} />
      </button>
    </div>
  )
}
