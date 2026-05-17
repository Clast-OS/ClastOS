export interface AgentProfile {
  id: string
  name: string
  provider_kind: string
  auth_mode: 'api_key' | 'oauth'
  base_url: string
  model: string
  stability: 'GA' | 'Beta' | 'Experimental'
  is_default: boolean
  has_secret: boolean
  supports_tools?: boolean
}

export interface AgentProvider {
  kind: string
  label: string
  stability: 'GA' | 'Beta' | 'Experimental'
  base_url: string
  supports_oauth: boolean
}

export interface AgentModel {
  id: string
  name: string
  supports_tools?: boolean
}

export interface AgentMessage {
  role: string
  content?: string
}

export interface AgentEvent {
  kind: string
  payload: Record<string, unknown>
  at: number
}

export interface AgentApproval {
  approval_id: string
  name: string
  arguments: Record<string, unknown> | string
  kind: 'write' | 'destructive' | 'operator'
  preview?: string
}

export interface AgentUiAction {
  action: string
  params: Record<string, unknown>
}

export interface AgentThread {
  thread_id: string
  profile_id: string
  title?: string
  messages: AgentMessage[]
  events: AgentEvent[]
  created_at?: number
}

export interface AgentThreadSummary {
  thread_id: string
  profile_id: string
  title: string
  created_at: number
}

export interface ChatStartResponse {
  thread_id: string
  status: string
}

/** Rendered UI message (built from event stream, not raw thread messages) */
export interface UiMessage {
  id: string
  role: 'user' | 'assistant' | 'tool' | 'error'
  content: string
  toolName?: string
  toolCallId?: string
  toolCalls?: unknown[]
}
