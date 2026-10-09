import { create } from 'zustand'
import { decideProposal, listPendingProposals } from './proposalsApi'
import type { AgentProposal, ProposalDecision, ProposalZone } from './types'

const POLL_MS = 5000

let timer: ReturnType<typeof setInterval> | null = null
let pollingProjectId: string | null = null

interface ProposalStoreState {
  pending: AgentProposal[]
  loading: boolean
  error: string | null
  lastFetchedAt: number | null
  fetchPending: (projectId: string | null) => Promise<void>
  decide: (
    proposalId: string,
    decision: ProposalDecision,
    options?: { note?: string; zones?: ProposalZone[] },
  ) => Promise<AgentProposal | null>
  startPolling: (projectId: string | null) => void
  stopPolling: () => void
}

export const useProposalStore = create<ProposalStoreState>((set, get) => ({
  pending: [],
  loading: false,
  error: null,
  lastFetchedAt: null,

  fetchPending: async (projectId) => {
    if (!projectId) {
      set({ pending: [], lastFetchedAt: Date.now() })
      return
    }
    set({ loading: true, error: null })
    try {
      const pending = await listPendingProposals(projectId)
      set({ pending, loading: false, lastFetchedAt: Date.now() })
    } catch (error) {
      set({
        loading: false,
        error: error instanceof Error ? error.message : 'Could not load proposals.',
      })
    }
  },

  decide: async (proposalId, decision, options = {}) => {
    try {
      const updated = await decideProposal(proposalId, decision, options)
      set((state) => ({
        pending: state.pending.filter((item) => item.proposal_id !== proposalId),
        error: null,
      }))
      return updated
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Could not record the decision.' })
      return null
    }
  },

  startPolling: (projectId) => {
    get().stopPolling()
    pollingProjectId = projectId
    if (!projectId) return
    void get().fetchPending(projectId)
    timer = setInterval(() => {
      if (document.hidden || !pollingProjectId) return
      void get().fetchPending(pollingProjectId)
    }, POLL_MS)
  },

  stopPolling: () => {
    pollingProjectId = null
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  },
}))

export const usePendingProposals = () => useProposalStore((s) => s.pending)
export const useProposalError = () => useProposalStore((s) => s.error)
