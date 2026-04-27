import { FileCode2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { listUserNodes } from './api'
import type { UserNodeRecord } from './types'
import { UserNodeCard } from './UserNodeCard'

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
          <UserNodeCard key={`${node.scope}:${node.id}`} node={node} />
        ))}
      </div>
    </section>
  )
}
