import { Handle, Position } from '@xyflow/react'
import type { WorkflowPort } from '../../plots/types'

interface Props {
  input?: WorkflowPort
  output?: WorkflowPort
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

export function WorkflowNodePortPairRow({ input, output }: Props) {
  return (
    <div className="relative flex min-h-[42px] items-center justify-between px-4">
      {input && (
        <>
          <Handle
            id={input.id}
            type="target"
            position={Position.Left}
            style={{ top: '50%', left: -10, width: 12, height: 12, transform: 'translateY(-50%)', background: 'var(--color-accentColor)', border: '2px solid var(--color-elevated)' }}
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
            type="source"
            position={Position.Right}
            style={{ top: '50%', right: -10, width: 12, height: 12, transform: 'translateY(-50%)', background: 'var(--color-success)', border: '2px solid var(--color-elevated)' }}
          />
        </>
      )}
      {!output && <div />}
    </div>
  )
}
