import { Handle, Position } from '@xyflow/react'
import type { WorkflowPort } from '../../plots/types'

interface Props {
  port: WorkflowPort
  type: 'source' | 'target'
}

export function WorkflowNodePortRow({ port, type }: Props) {
  const isSource = type === 'source'

  return (
    <div className={`relative flex min-h-[34px] items-center ${isSource ? 'justify-end pr-4 text-right' : 'pl-4'} text-slate-300`}>
      {!isSource && (
        <Handle
          id={port.id}
          type="target"
          position={Position.Left}
          style={{ top: '50%', left: -10, width: 12, height: 12, transform: 'translateY(-50%)', background: '#3B82F6', border: '2px solid #1E2530' }}
        />
      )}
      <div className="flex flex-col">
        <span className="text-sm leading-none">{port.name}</span>
        <span className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">
          {port.type}
        </span>
      </div>
      {isSource && (
        <Handle
          id={port.id}
          type="source"
          position={Position.Right}
          style={{ top: '50%', right: -10, width: 12, height: 12, transform: 'translateY(-50%)', background: '#10B981', border: '2px solid #1E2530' }}
        />
      )}
    </div>
  )
}
