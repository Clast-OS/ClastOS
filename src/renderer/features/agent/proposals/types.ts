export interface ProposalZone {
  name: string
  top_md: number
  base_md: number
}

export interface AgentProposal {
  proposal_id: string
  well_id: string
  kind: string
  title: string
  detail: string
  payload: {
    dataset_name?: string | null
    zones: ProposalZone[]
  }
  status: string
  source: string
  created_at: string | null
  decided_at: string | null
  decision_note: string | null
  applied_dataset_id: string | null
}

export type ProposalDecision = 'accepted' | 'rejected'
