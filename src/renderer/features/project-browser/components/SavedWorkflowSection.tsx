import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react'
import type { SavedWorkflow } from '../types'

interface Props {
  workflows: SavedWorkflow[]
  expanded: boolean
  selectedNode: string | null
  onToggle: () => void
  onOpenWorkflow: (workflow: SavedWorkflow) => void
  onWorkflowContextMenu: (event: React.MouseEvent, workflow: SavedWorkflow, nodeId: string) => void
}

export default function SavedWorkflowSection(props: Props) {
  return (
    <div>
      <button
        type="button"
        onClick={props.onToggle}
        className="flex h-[28px] w-full items-center px-1 text-left hover:bg-surface"
      >
        <span className="mr-1 text-text-disabled">
          {props.expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        </span>
        <GitBranch size={14} className="mr-2 text-accentColor" />
        <span className="text-[12px] font-medium text-text-primary">Workflows</span>
      </button>
      {props.expanded && props.workflows.map((workflow) => {
        const nodeId = `workflow-${workflow.workflow_id}`
        return (
          <button
            key={workflow.workflow_id}
            type="button"
            onClick={() => props.onOpenWorkflow(workflow)}
            onContextMenu={(event) => props.onWorkflowContextMenu(event, workflow, nodeId)}
            className={`flex h-[28px] w-full items-center pl-7 pr-2 text-left ${props.selectedNode === nodeId ? 'bg-elevated' : 'hover:bg-surface'}`}
          >
            <GitBranch size={12} className="mr-2 text-text-secondary" />
            <span className="truncate text-[12px] text-text-primary">{workflow.name}</span>
          </button>
        )
      })}
    </div>
  )
}
