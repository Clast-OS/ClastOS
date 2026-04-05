import { getWorkflowNodes } from '../../plots'

interface Props {
  workflowId: string | null
}

const CATEGORY_ORDER = ['Source', 'QC', 'Visualization', 'Computation', 'ML', 'Output'] as const

export function WorkflowNodePalette({ workflowId }: Props) {
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    plots: getWorkflowNodes(category),
  })).filter((group) => group.plots.length > 0)

  return (
    <div className="w-48 shrink-0 overflow-y-auto border-r border-[#1E2530] bg-[#0D1117]">
      <div className="border-b border-[#1E2530] px-3 py-2 text-xs uppercase tracking-widest text-slate-500">
        Node Palette
      </div>
      {groups.map(({ category, plots }) => (
        <div key={category}>
          <div className="mt-2 px-3 py-1 text-[10px] uppercase tracking-widest text-slate-600">
            {category}
          </div>
          {plots.map((plot) => (
            <div
              key={plot.type}
              draggable={Boolean(workflowId)}
              onDragStart={(event) => {
                event.dataTransfer.setData('workflow-node-type', plot.type)
                event.dataTransfer.effectAllowed = 'copy'
              }}
              className="flex cursor-grab select-none items-center gap-2 px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-[#1E2530] hover:text-white"
              style={{ borderLeft: `3px solid ${plot.node.color}` }}
            >
              <plot.icon size={13} className="shrink-0" />
              <span className="truncate">{plot.displayName}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
