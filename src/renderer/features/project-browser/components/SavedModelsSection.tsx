import { ChevronDown, ChevronRight, Cpu } from 'lucide-react'
import type { SavedModelSummary } from '../../workflow/editor/modelLibrary'

interface Props {
  models: SavedModelSummary[]
  expanded: boolean
  selectedNode: string | null
  onToggle: () => void
  onOpenModel: (model: SavedModelSummary) => void
}

export default function SavedModelsSection(props: Props) {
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
        <Cpu size={14} className="mr-2 text-accentColor" />
        <span className="text-[12px] font-medium text-text-primary">Saved Models</span>
        <span className="ml-auto pr-1 text-[10px] text-text-muted">{props.models.length}</span>
      </button>
      {props.expanded && props.models.map((model) => {
        const nodeId = `saved-model-${model.model_id}`
        return (
          <button
            key={model.model_id}
            type="button"
            onClick={() => props.onOpenModel(model)}
            onDoubleClick={() => props.onOpenModel(model)}
            className={`flex h-[28px] w-full items-center pl-7 pr-2 text-left ${props.selectedNode === nodeId ? 'bg-elevated' : 'hover:bg-surface'}`}
          >
            <Cpu size={12} className="mr-2 text-text-secondary" />
            <span className="truncate text-[12px] text-text-primary">{model.name}</span>
            <span className="ml-auto pl-2 text-[10px] text-text-muted">{model.algorithm}</span>
          </button>
        )
      })}
    </div>
  )
}
