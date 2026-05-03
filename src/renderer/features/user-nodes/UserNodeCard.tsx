import { AlertTriangle, CheckCircle2, Pencil, Play } from 'lucide-react'
import { useState } from 'react'
import type { UserNodeRecord } from './types'
import { UserNodeRunPanel } from './UserNodeRunPanel'
import { userNodeStatus } from './userNodeStatus'

interface Props {
  node: UserNodeRecord
  onEdit: (node: UserNodeRecord) => void
}

export function UserNodeCard({ node, onEdit }: Props) {
  const [open, setOpen] = useState(false)
  const canRun = node.valid && node.active
  return (
    <div className="rounded-[6px] border border-borderColor p-3">
      <div className="flex items-start gap-3">
        {node.valid ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400" />
        ) : (
          <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-300" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-inter text-sm font-medium text-white">{node.name}</p>
            <span className="font-jetbrains text-[11px] uppercase text-text-secondary">{node.scope}</span>
            <span className="font-jetbrains text-[11px] text-text-secondary">{userNodeStatus(node)}</span>
          </div>
          <p className="mt-1 truncate font-jetbrains text-[11px] text-text-muted">{node.python_path}</p>
          {node.errors[0] && <p className="mt-2 text-xs text-amber-200">{node.errors[0]}</p>}
        </div>
        <button type="button" onClick={() => onEdit(node)} title="Edit contract" className="rounded-[6px] border border-borderColor p-2 text-text-secondary hover:bg-elevated hover:text-white">
          <Pencil className="h-4 w-4" />
        </button>
        {canRun && (
          <button type="button" onClick={() => setOpen((value) => !value)} title="Test run" className="rounded-[6px] border border-borderColor p-2 text-text-secondary hover:bg-elevated hover:text-white">
            <Play className="h-4 w-4" />
          </button>
        )}
      </div>
      {open && <UserNodeRunPanel node={node} />}
    </div>
  )
}
