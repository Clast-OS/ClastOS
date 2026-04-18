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

export interface AgentThread {
  thread_id: string
  profile_id: string
  messages: AgentMessage[]
  events: AgentEvent[]
}
