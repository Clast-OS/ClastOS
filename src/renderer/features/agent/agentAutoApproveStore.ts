import { create } from 'zustand'

interface AgentAutoApproveState {
  agentAutoApprove: boolean
  toggleAgentAutoApprove: () => void
}

export const useAgentAutoApproveStore = create<AgentAutoApproveState>()((set) => ({
  agentAutoApprove: false,
  toggleAgentAutoApprove: () => set((state) => ({ agentAutoApprove: !state.agentAutoApprove })),
}))
