import { FileCode2, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { getUserNodeSource, listUserNodes } from './api'
import { usePropertiesStore } from '../../stores/propertiesStore'
import type { UserNodeRecord } from './types'
import { groupUserNodesByCategory } from './userNodeCategories'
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
  }
  const editDraft = (node: UserNodeRecord) => {
    editor.openExistingDraft(node)
    getUserNodeSource(node.id)
      .then((source) => editor.mergeDraftForId(node.id, source))
      .catch(() => setError('Could not load user node source.'))
  }
  const nodeGroups = groupUserNodesByCategory(nodes)

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3 border-b border-borderColor pb-3">
        <FileCode2 className="h-5 w-5 text-agent" />
        <h2 className="font-inter text-lg font-semibold text-white">User Nodes</h2>
        <button type="button" onClick={editor.openNewDraft} title="New node" className="ml-auto rounded-[6px] border border-borderColor p-2 text-text-secondary hover:bg-elevated hover:text-white">
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {editor.draft && <UserNodeContractForm draft={editor.draft} onCancel={editor.closeDraft} onChange={editor.setDraft} onSaved={onSaved} />}
      {loading && <div className="h-16 rounded-[6px] bg-surface" />}
      {error && <p className="text-sm text-red-300">{error}</p>}
      {!loading && !error && nodes.length === 0 && (
        <p className="text-sm text-text-secondary">No user node contracts found.</p>
      )}
      <div className="space-y-4">
        {nodeGroups.map((group) => (
          <div key={group.category} className="space-y-2">
            <div className="font-jetbrains text-[11px] uppercase tracking-widest text-text-secondary">{group.category}</div>
            {group.nodes.map((node) => (
              <UserNodeCard key={`${node.scope}:${node.id}`} node={node} onEdit={editDraft} />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
