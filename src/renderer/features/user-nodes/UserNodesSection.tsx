import { FileCode2, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { getUserNodeSource, listUserNodes } from './api'
import { usePropertiesStore } from '../../stores/propertiesStore'
import type { UserNodeRecord } from './types'
import { UserNodeCard } from './UserNodeCard'
import { UserNodeContractForm } from './UserNodeContractForm'
import { useUserNodeEditorStore } from './userNodeEditorStore'

export function UserNodesSection() {
  const [nodes, setNodes] = useState<UserNodeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const setContext = usePropertiesStore((state) => state.setContext)
  const clearContext = usePropertiesStore((state) => state.clearContext)
  const editor = useUserNodeEditorStore(useShallow((state) => ({
    closeDraft: state.closeDraft,
    draft: state.draft,
    mergeDraftForId: state.mergeDraftForId,
    openExistingDraft: state.openExistingDraft,
    openNewDraft: state.openNewDraft,
    setDraft: state.setDraft,
  })))

  useEffect(() => {
    setContext({ type: 'user_nodes' })
    return () => {
      if (usePropertiesStore.getState().context?.type === 'user_nodes') clearContext()
    }
  }, [clearContext, setContext])

  useEffect(() => {
    let alive = true
    listUserNodes()
      .then((items) => { if (alive) setNodes(items) })
      .catch(() => { if (alive) setError('Could not load user nodes.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const onSaved = (node: UserNodeRecord) => {
    setNodes((current) => [node, ...current.filter((item) => item.id !== node.id)])
    editor.closeDraft()
  }
  const editDraft = (node: UserNodeRecord) => {
    editor.openExistingDraft(node)
    getUserNodeSource(node.id)
      .then((source) => editor.mergeDraftForId(node.id, source))
      .catch(() => setError('Could not load user node source.'))
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3 border-b border-[#30363D] pb-3">
        <FileCode2 className="h-5 w-5 text-[#8B5CF6]" />
        <h2 className="font-inter text-lg font-semibold text-white">User Nodes</h2>
        <button type="button" onClick={editor.openNewDraft} title="New node" className="ml-auto rounded-[6px] border border-[#30363D] p-2 text-[#94A3B8] hover:bg-[#1E2530] hover:text-white">
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {editor.draft && <UserNodeContractForm draft={editor.draft} onCancel={editor.closeDraft} onChange={editor.setDraft} onSaved={onSaved} />}
      {loading && <div className="h-16 rounded-[6px] bg-[#161B22]" />}
      {error && <p className="text-sm text-red-300">{error}</p>}
      {!loading && !error && nodes.length === 0 && (
        <p className="text-sm text-[#94A3B8]">No user node contracts found.</p>
      )}
      <div className="space-y-2">
        {nodes.map((node) => (
          <UserNodeCard key={`${node.scope}:${node.id}`} node={node} onEdit={editDraft} />
        ))}
      </div>
    </section>
  )
}
