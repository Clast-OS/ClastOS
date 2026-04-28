import { FileCode2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { listUserNodes } from '../../features/user-nodes/api'
import type { UserNodeRecord } from '../../features/user-nodes/types'
import { getNodesByCategory } from '../nodes'
import { userNodeType } from '../nodes/userNode'

interface Props {
  workflowId: string | null
}

const CATEGORY_ORDER = ['Source', 'Computation'] as const

export function WorkflowNodePalette({ workflowId }: Props) {
  const [userNodes, setUserNodes] = useState<UserNodeRecord[]>([])
  const nodesByCategory = getNodesByCategory()
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    nodes: nodesByCategory[category] ?? [],
  })).filter((group) => group.nodes.length > 0)

  useEffect(() => {
    let alive = true
    listUserNodes().then((nodes) => {
      if (alive) setUserNodes(nodes.filter((node) => node.active && node.valid))
    }).catch(() => { if (alive) setUserNodes([]) })
    return () => { alive = false }
  }, [])

  return (
    <div className="w-48 shrink-0 overflow-y-auto border-r border-[#1E2530] bg-[#0D1117]">
      <div className="border-b border-[#1E2530] px-3 py-2 text-xs uppercase tracking-widest text-slate-500">Node Palette</div>
      {groups.map(({ category, nodes }) => (
        <div key={category}>
          <div className="mt-2 px-3 py-1 text-[10px] uppercase tracking-widest text-slate-600">
            {category}
          </div>
          {nodes.map((node) => (
            <div
              key={node.type}
              draggable={Boolean(workflowId)}
              onDragStart={(event) => {
                event.dataTransfer.setData('workflow-node-type', node.type)
                event.dataTransfer.effectAllowed = 'copy'
              }}
              className="flex cursor-grab select-none items-center gap-2 px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-[#1E2530] hover:text-white"
              style={{ borderLeft: `3px solid ${node.color}` }}
            >
              <node.icon size={13} className="shrink-0" />
              <span className="truncate">{node.displayName}</span>
            </div>
          ))}
        </div>
      ))}
      {userNodes.length > 0 && (
        <div>
          <div className="mt-2 px-3 py-1 text-[10px] uppercase tracking-widest text-slate-600">
            User Nodes
          </div>
          {userNodes.map((node) => (
            <div
              key={`${node.scope}:${node.id}`}
              draggable={Boolean(workflowId)}
              onDragStart={(event) => {
                event.dataTransfer.setData('workflow-node-type', userNodeType(node.id))
                event.dataTransfer.effectAllowed = 'copy'
              }}
              className="flex cursor-grab select-none items-center gap-2 px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-[#1E2530] hover:text-white"
              style={{ borderLeft: '3px solid #06B6D4' }}
            >
              <FileCode2 size={13} className="shrink-0" />
              <span className="truncate">{node.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
