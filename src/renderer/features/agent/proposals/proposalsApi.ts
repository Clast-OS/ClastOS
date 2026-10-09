import { fetchBackendJson } from '../../../lib/backendJson'
import type { AgentProposal, ProposalDecision, ProposalZone } from './types'

export const listPendingProposals = async (projectId?: string | null, wellId?: string | null) => {
  const params = new URLSearchParams()
  if (projectId) params.set('project_id', projectId)
  if (wellId) params.set('well_id', wellId)
  const query = params.toString()
  return fetchBackendJson<AgentProposal[]>(`/proposals/pending${query ? `?${query}` : ''}`)
}

export const decideProposal = async (
  proposalId: string,
  decision: ProposalDecision,
  options: { note?: string; zones?: ProposalZone[]; actor?: string } = {},
) =>
  fetchBackendJson<AgentProposal>(`/proposals/${proposalId}/decision`, {
    method: 'POST',
    body: JSON.stringify({
      decision,
      note: options.note,
      zones: options.zones,
      actor: options.actor ?? 'app',
    }),
  })
