import { useEffect, useMemo, useState } from 'react'
import { listProfiles, sendMessage } from '../api'
import type { AgentProfile, AgentThread } from '../types'
import { AgentComposer } from './AgentComposer'
import { AgentHeader } from './AgentHeader'
import { AgentMessages } from './AgentMessages'
import { useAppStore } from '../../../shared/stores/appStore'

export function AgentPanel() {
  const open = useAppStore((s) => s.agentPanelOpen)
  const setOpen = useAppStore((s) => s.setAgentPanelOpen)
  const [profiles, setProfiles] = useState<AgentProfile[]>([])
  const [thread, setThread] = useState<AgentThread | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) void listProfiles().then(setProfiles).catch(() => setProfiles([])) }, [open])
  const profile = useMemo(() => profiles.find((item) => item.is_default) || profiles[0] || null, [profiles])
  const onSend = async (message: string) => {
    if (!profile) return
    setBusy(true)
    try { setThread(await sendMessage(profile.id, message, thread?.thread_id)) } finally { setBusy(false) }
  }
  if (!open) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[70]">
      <div className="pointer-events-auto absolute right-6 top-20 flex h-[calc(100vh-7rem)] w-[420px] flex-col rounded-[6px] border border-[#30363D] bg-[#0D1117] shadow-2xl">
        <AgentHeader profile={profile} onClose={() => setOpen(false)} />
        {!profile ? <div className="px-4 py-6 text-sm text-[#64748B]">Create a provider profile in Settings to use the agent.</div> : <AgentMessages thread={thread} />}
        <AgentComposer disabled={!profile || busy} onSend={onSend} />
      </div>
    </div>
  )
}
