import { AlertTriangle, CheckCircle2, FileCode2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { listUserNodes } from './api'
import type { UserNodeRecord } from './types'

const label = (node: UserNodeRecord) => {
  if (!node.valid) return 'Invalid'
  if (node.agent_visible) return 'Agent visible'
  if (node.active) return 'Manual only'
  return 'Inactive'
}

export function UserNodesSection() {
  const [nodes, setNodes] = useState<UserNodeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    listUserNodes()
      .then((items) => { if (alive) setNodes(items) })
      .catch(() => { if (alive) setError('Could not load user nodes.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3 border-b border-[#30363D] pb-3">
        <FileCode2 className="h-5 w-5 text-[#8B5CF6]" />
        <h2 className="font-inter text-lg font-semibold text-white">User Nodes</h2>
      </div>
      {loading && <div className="h-16 rounded-[6px] bg-[#161B22]" />}
      {error && <p className="text-sm text-red-300">{error}</p>}
      {!loading && !error && nodes.length === 0 && (
        <p className="text-sm text-[#94A3B8]">No user node contracts found.</p>
      )}
      <div className="space-y-2">
        {nodes.map((node) => (
          <div key={`${node.scope}:${node.id}`} className="rounded-[6px] border border-[#30363D] p-3">
            <div className="flex items-start gap-3">
              {node.valid ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-300" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-inter text-sm font-medium text-white">{node.name}</p>
                  <span className="font-jetbrains text-[11px] uppercase text-[#94A3B8]">{node.scope}</span>
                  <span className="font-jetbrains text-[11px] text-[#94A3B8]">{label(node)}</span>
                </div>
                <p className="mt-1 truncate font-jetbrains text-[11px] text-[#64748B]">{node.python_path}</p>
                {node.errors[0] && <p className="mt-2 text-xs text-amber-200">{node.errors[0]}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
