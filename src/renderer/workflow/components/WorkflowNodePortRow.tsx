import { Handle, Position } from '@xyflow/react'
import type { WorkflowPort } from '../../plots/types'

interface Props {
  port: WorkflowPort
  type: 'source' | 'target'
}

export function WorkflowNodePortRow({ port, type }: Props) {
  const isSource = type === 'source'

  return (
    <div className={`relative flex items-center gap-2 text-xs text-slate-400 ${isSource ? 'justify-end' : ''}`}>
      {!isSource && (
        <Handle
          id={port.id}
          type="target"
          position={Position.Left}
          style={{ top: '50%', left: -8, width: 12, height: 12, transform: 'translateY(-50%)', background: '#3B82F6', border: '2px solid #1E2530' }}
        />
      )}
      {isSource && <span className="text-[10px] text-slate-600">{port.type}</span>}
      <span>{port.name}</span>
      {!isSource && <span className="text-[10px] text-slate-600">{port.type}</span>}
      {isSource && (
        <Handle
          id={port.id}
          type="source"
          position={Position.Right}
          style={{ top: '50%', right: -8, width: 12, height: 12, transform: 'translateY(-50%)', background: '#10B981', border: '2px solid #1E2530' }}
        />
      )}
    </div>
  )
}
