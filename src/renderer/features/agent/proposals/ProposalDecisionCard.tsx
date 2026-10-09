import { useState } from 'react'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { openProposalWell } from './openProposalWell'
import { applyAcceptedProposal } from './applyAcceptedProposal'
import { usePendingProposals, useProposalError, useProposalStore } from './useProposalStore'
import type { AgentProposal, ProposalZone } from './types'

const buttonBase = 'rounded-[6px] px-3 py-1 text-[12px] font-medium transition-colors'

function wellName(wellId: string, wells: Array<{ well_id: string; well_name: string }>) {
  return wells.find((well) => well.well_id === wellId)?.well_name ?? wellId
}

function ZoneRows({ zones, editable, drafts, onDraft }: {
  zones: ProposalZone[]
  editable: boolean
  drafts: Array<{ name: string; top: string; base: string }>
  onDraft: (index: number, field: 'name' | 'top' | 'base', value: string) => void
}) {
  return (
    <div className="mt-2 space-y-1">
      {zones.map((zone, index) => (
        <div key={`${zone.name}:${zone.top_md}`} className="flex items-center gap-2 font-mono text-[11px]">
          {editable ? (
            <>
              <input
                aria-label={`Zone ${index + 1} name`}
                className="w-24 rounded-[6px] border border-white/20 bg-black/40 px-1 py-0.5 text-white"
                value={drafts[index]?.name ?? ''}
                onChange={(event) => onDraft(index, 'name', event.target.value)}
              />
              <input
                aria-label={`Zone ${index + 1} top`}
                className="w-20 rounded-[6px] border border-white/20 bg-black/40 px-1 py-0.5 text-white"
                value={drafts[index]?.top ?? ''}
                onChange={(event) => onDraft(index, 'top', event.target.value)}
              />
              <span className="text-white/40">–</span>
              <input
                aria-label={`Zone ${index + 1} base`}
                className="w-20 rounded-[6px] border border-white/20 bg-black/40 px-1 py-0.5 text-white"
                value={drafts[index]?.base ?? ''}
                onChange={(event) => onDraft(index, 'base', event.target.value)}
              />
            </>
          ) : (
            <>
              <span className="text-white">{zone.name}</span>
              <span className="text-white/50">{zone.top_md.toFixed(2)} – {zone.base_md.toFixed(2)}</span>
            </>
          )}
        </div>
      ))}
    </div>
  )
}

function ProposalCard({ proposal }: { proposal: AgentProposal }) {
  const decide = useProposalStore((s) => s.decide)
  const wells = useProjectStore((s) => s.wells)
  const [editing, setEditing] = useState(false)
  const [drafts, setDrafts] = useState<Array<{ name: string; top: string; base: string }>>([])
  const [localError, setLocalError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const startEditing = () => {
    setDrafts(proposal.payload.zones.map((zone) => ({
      name: zone.name,
      top: String(zone.top_md),
      base: String(zone.base_md),
    })))
    setLocalError(null)
    setEditing(true)
  }

  const onDraft = (index: number, field: 'name' | 'top' | 'base', value: string) => {
    setDrafts((current) => current.map((draft, i) => (i === index ? { ...draft, [field]: value } : draft)))
  }

  const parseDrafts = (): ProposalZone[] | null => {
    const parsed: ProposalZone[] = []
    for (const [index, draft] of drafts.entries()) {
      const name = draft.name.trim()
      const top = Number(draft.top)
      const base = Number(draft.base)
      if (!name) {
        setLocalError(`Zone ${index + 1} needs a name.`)
        return null
      }
      if (!Number.isFinite(top) || !Number.isFinite(base) || top >= base) {
        setLocalError(`Zone ${index + 1} needs numbers with top above base.`)
        return null
      }
      parsed.push({ name, top_md: top, base_md: base })
    }
    return parsed
  }

  const runDecision = async (decision: 'accepted' | 'rejected', zones?: ProposalZone[]) => {
    setBusy(true)
    setLocalError(null)
    const updated = await decide(proposal.proposal_id, decision, zones ? { zones } : undefined)
    if (updated && decision === 'accepted' && updated.applied_dataset_id) {
      try {
        await applyAcceptedProposal(proposal, updated.applied_dataset_id)
      } catch {
        setLocalError('Accepted, but the canvas could not show the new zones. Reload the well.')
      }
    }
    setBusy(false)
  }

  const acceptModified = async () => {
    const zones = parseDrafts()
    if (!zones) return
    setEditing(false)
    await runDecision('accepted', zones)
  }

  return (
    <div className="rounded-[6px] border border-[#8B5CF6]/50 bg-[#14101f] p-3">
      <div className="flex items-center gap-2">
        <span className="rounded-[6px] bg-[#8B5CF6]/25 px-1.5 py-0.5 text-[10px] font-medium text-[#c4b5fd]">
          {proposal.source === 'mcp' ? 'Terminal' : proposal.source}
        </span>
        <span className="truncate text-[12px] font-medium text-white">{proposal.title || 'Zone proposal'}</span>
      </div>
      <div className="mt-1 font-mono text-[11px] text-white/60">{wellName(proposal.well_id, wells)}</div>
      {proposal.detail && <div className="mt-1 text-[11px] text-white/70">{proposal.detail}</div>}
      <ZoneRows zones={proposal.payload.zones} editable={editing} drafts={drafts} onDraft={onDraft} />
      {localError && <div className="mt-2 text-[11px] text-red-300">{localError}</div>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {editing ? (
          <>
            <button type="button" disabled={busy} onClick={acceptModified} className={`${buttonBase} bg-[#8B5CF6] text-white hover:bg-[#7c3aed] disabled:opacity-50`}>
              Accept modified
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(false)} className={`${buttonBase} border border-white/20 text-white/80 hover:bg-white/10`}>
              Cancel
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => void runDecision('accepted')} className={`${buttonBase} bg-[#8B5CF6] text-white hover:bg-[#7c3aed] disabled:opacity-50`}>
              Accept
            </button>
            <button type="button" disabled={busy} onClick={startEditing} className={`${buttonBase} border border-white/20 text-white/80 hover:bg-white/10`}>
              Modify
            </button>
            <button type="button" disabled={busy} onClick={() => void runDecision('rejected')} className={`${buttonBase} border border-white/20 text-white/80 hover:bg-white/10`}>
              Reject
            </button>
          </>
        )}
        <button type="button" onClick={() => void openProposalWell(proposal.well_id)} className={`${buttonBase} border border-white/20 text-white/80 hover:bg-white/10`}>
          Open well
        </button>
      </div>
    </div>
  )
}

export function ProposalDecisionCard() {
  const pending = usePendingProposals()
  const error = useProposalError()
  if (pending.length === 0 && !error) return null
  return (
    <div className="fixed bottom-4 right-4 z-50 w-80 space-y-2">
      {error && <div className="rounded-[6px] border border-red-400/40 bg-[#1f1014] p-2 text-[11px] text-red-200">{error}</div>}
      {pending.map((proposal) => <ProposalCard key={proposal.proposal_id} proposal={proposal} />)}
    </div>
  )
}
