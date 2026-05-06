import { Handle, Position } from '@xyflow/react'
import type { WorkflowPort } from '../../plots/types'

interface Props {
  input?: WorkflowPort
  output?: WorkflowPort
  isConnectable?: boolean
}

function PortLabel({ align, port }: { align: 'left' | 'right'; port: WorkflowPort }) {
  return (
    <div className={`flex max-w-[44%] flex-col ${align === 'right' ? 'items-end text-right' : ''}`}>
      <span className="text-sm leading-none text-slate-300">{port.name}</span>
      <span className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">
        {port.type}
      </span>
    </div>
  )
}

export function WorkflowNodePortPairRow({ input, output, isConnectable }: Props) {
  return (
    <div className="relative flex min-h-[42px] items-center justify-between px-4">
      {input && (
        <>
          <Handle
            id={input.id}
            isConnectable={isConnectable}
            type="target"
            position={Position.Left}
            style={{ top: '50%', left: 0, width: 14, height: 14, transform: 'translateY(-50%)', background: 'var(--color-accent)', border: '2px solid var(--color-elevated)' }}
          />
          <PortLabel align="left" port={input} />
        </>
      )}
      {!input && <div />}
      {output && (
        <>
          <PortLabel align="right" port={output} />
          <Handle
            id={output.id}
            isConnectable={isConnectable}
            type="source"
            position={Position.Right}
            style={{ top: '50%', right: 0, width: 14, height: 14, transform: 'translateY(-50%)', background: 'var(--color-success)', border: '2px solid var(--color-elevated)' }}
          />
        </>
      )}
      {!output && <div />}
    </div>
  )
}
