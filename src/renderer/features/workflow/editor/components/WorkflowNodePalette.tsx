import { Check, ChevronDown, ChevronRight, FileCode2, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { listUserNodes } from '../../../user-nodes/api'
import type { UserNodeRecord } from '../../../user-nodes/types'
import { useNodePaletteStore } from '../nodePaletteStore'
import { getNodesByCategory } from '../nodes'
import { userNodeType } from '../nodes/userNode'
import { buildNodePaletteGroups, paletteItemId, type NodePaletteItem } from './nodePaletteGroups'
import { isQcPipelineTarget, quickAddNodeFromPalette } from '../pipelineTemplates'

interface Props {
  workflowId: string | null
}

export function WorkflowNodePalette({ workflowId }: Props) {
  const [userNodes, setUserNodes] = useState<UserNodeRecord[]>([])
  const [creatingCategory, setCreatingCategory] = useState(false)
  const [categoryDraft, setCategoryDraft] = useState('')
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null)
  const { addCategory, assignNodeCategory, assignments, collapsedCategories, customCategories, toggleCategoryCollapsed } = useNodePaletteStore(
    useShallow((state) => ({
      addCategory: state.addCategory,
      assignNodeCategory: state.assignNodeCategory,
      assignments: state.assignments,
      collapsedCategories: state.collapsedCategories,
      customCategories: state.customCategories,
      toggleCategoryCollapsed: state.toggleCategoryCollapsed,
    })),
  )
  const nodesByCategory = getNodesByCategory()
  const groups = buildNodePaletteGroups(nodesByCategory, userNodes, { assignments, customCategories })
  const saveCategory = () => {
    const category = categoryDraft.trim()
    if (!category) return
    addCategory(category)
    setCategoryDraft('')
    setCreatingCategory(false)
  }

  useEffect(() => {
    let alive = true
    listUserNodes().then((nodes) => {
      if (alive) setUserNodes(nodes)
    }).catch(() => { if (alive) setUserNodes([]) })
    return () => { alive = false }
  }, [])

  return (
    <div className="h-full w-full overflow-y-auto bg-base">
      <div className="border-b border-elevated px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="text-xs uppercase tracking-widest text-slate-500">Node Palette</div>
          <button type="button" onClick={() => setCreatingCategory(true)} title="New category" className="ml-auto rounded-[6px] border border-borderColor p-1.5 text-text-secondary hover:bg-elevated hover:text-white">
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
        {creatingCategory && (
          <form
            className="mt-2 flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              saveCategory()
            }}
          >
            <input
              value={categoryDraft}
              onChange={(event) => setCategoryDraft(event.target.value)}
              placeholder="Category name"
              className="min-w-0 flex-1 rounded-[6px] border border-borderColor bg-base px-2 py-1.5 text-xs text-white outline-none"
            />
            <button type="submit" title="Create category" className="rounded-[6px] border border-borderColor p-1.5 text-text-secondary hover:bg-elevated hover:text-white">
              <Check className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => { setCreatingCategory(false); setCategoryDraft('') }} title="Cancel" className="rounded-[6px] border border-borderColor p-1.5 text-text-secondary hover:bg-elevated hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        )}
      </div>
      {groups.map(({ category, items }) => (
        <PaletteGroup
          key={category}
          category={category}
          collapsed={Boolean(collapsedCategories[category])}
          draggingItemId={draggingItemId}
          items={items}
          onAssignNodeCategory={assignNodeCategory}
          onDragEnd={() => setDraggingItemId(null)}
          onDragStart={setDraggingItemId}
          onDoubleClickItem={(type) => quickAddNodeFromPalette(workflowId, type)}
          onToggleCollapsed={toggleCategoryCollapsed}
        />
      ))}
    </div>
  )
}

function PaletteGroup({
  category,
  collapsed,
  draggingItemId,
  items,
  onAssignNodeCategory,
  onDoubleClickItem,
  onDragEnd,
  onDragStart,
  onToggleCollapsed,
}: {
  category: string
  collapsed: boolean
  draggingItemId: string | null
  items: NodePaletteItem[]
  onAssignNodeCategory: (nodeId: string, category: string) => void
  onDoubleClickItem: (type: string) => void
  onDragEnd: () => void
  onDragStart: (itemId: string) => void
  onToggleCollapsed: (category: string) => void
}) {
  const ChevronIcon = collapsed ? ChevronRight : ChevronDown
  return (
    <div
      className={`border border-transparent transition-colors ${draggingItemId ? 'border-dashed border-borderColor bg-surface/30' : ''}`}
      onDragOver={(event) => {
        if (!Array.from(event.dataTransfer.types).includes(PALETTE_ITEM_TRANSFER_TYPE)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
      }}
      onDrop={(event) => {
        const itemId = event.dataTransfer.getData(PALETTE_ITEM_TRANSFER_TYPE)
        if (!itemId) return
        event.preventDefault()
        event.stopPropagation()
        onAssignNodeCategory(itemId, category)
        onDragEnd()
      }}
    >
      <button
        type="button"
        aria-expanded={!collapsed}
        aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${category} nodes`}
        onClick={() => onToggleCollapsed(category)}
        className="mt-2 flex w-full items-center gap-1.5 px-3 py-1 text-left text-[10px] uppercase tracking-widest text-slate-600 transition-colors hover:bg-elevated hover:text-slate-300"
      >
        <ChevronIcon className="h-3 w-3 shrink-0" />
        <span className="truncate">{category}</span>
      </button>
      {!collapsed && (
        <>
          {items.length === 0 && <div className="px-3 py-2 text-xs text-text-muted">No nodes assigned.</div>}
          {items.map((item) => (
            <PaletteItem
              key={paletteItemId(item)}
              item={item}
              onDoubleClickItem={onDoubleClickItem}
              onDragEnd={onDragEnd}
              onDragStart={onDragStart}
            />
          ))}
        </>
      )}
    </div>
  )
}

function PaletteItem({
  item,
  onDoubleClickItem,
  onDragEnd,
  onDragStart,
}: {
  item: NodePaletteItem
  onDoubleClickItem: (type: string) => void
  onDragEnd: () => void
  onDragStart: (itemId: string) => void
}) {
  const itemId = paletteItemId(item)
  if (item.kind === 'user') {
    return (
      <div
        draggable
        onDragEnd={onDragEnd}
        onDoubleClick={() => onDoubleClickItem(userNodeType(item.node.id))}
        onDragStart={(event) => {
          event.dataTransfer.setData('workflow-node-type', userNodeType(item.node.id))
          event.dataTransfer.setData(PALETTE_ITEM_TRANSFER_TYPE, itemId)
          event.dataTransfer.effectAllowed = 'copyMove'
          onDragStart(itemId)
        }}
        className="flex cursor-grab select-none items-center gap-2 px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-elevated hover:text-white"
        style={{ borderLeft: '3px solid var(--color-info)' }}
        title="Double-click to quick-add"
      >
        <FileCode2 size={13} className="shrink-0" />
        <span className="truncate">{item.node.name}</span>
      </div>
    )
  }
  const Icon = item.node.icon
  const pipelineTarget = isQcPipelineTarget(item.node.type)
  return (
    <div
      draggable
      onDragEnd={onDragEnd}
      onDoubleClick={() => onDoubleClickItem(item.node.type)}
      onDragStart={(event) => {
        event.dataTransfer.setData('workflow-node-type', item.node.type)
        event.dataTransfer.setData(PALETTE_ITEM_TRANSFER_TYPE, itemId)
        event.dataTransfer.effectAllowed = 'copyMove'
        onDragStart(itemId)
      }}
      className="flex cursor-grab select-none items-center gap-2 px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-elevated hover:text-white"
      style={{ borderLeft: `3px solid ${item.node.color}` }}
      title={pipelineTarget ? `Double-click to drop Scope + QC Audit + ${item.node.displayName}, wired` : 'Double-click to quick-add'}
    >
      <Icon size={13} className="shrink-0" />
      <span className="truncate">{item.node.displayName}</span>
    </div>
  )
}

const PALETTE_ITEM_TRANSFER_TYPE = 'application/x-clastos-node-palette-item'
