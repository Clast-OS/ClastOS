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
  max_tokens?: number
  auto_start?: boolean
  local_server_binary?: string
  local_gguf_path?: string
  local_extra_args?: string
  local_mmproj_path?: string
  local_ctx_size?: number | null
  local_ngl?: number | null
  embedding_base_url?: string
  embedding_model?: string
}

export interface LocalServerStatus {
  running: boolean
  auto_start: boolean
  port: number
  pid: number | null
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

export interface UiMessage {
  id: string
  role: 'user' | 'assistant' | 'tool' | 'checkpoint' | 'error'
  content: string
  toolName?: string
  toolCallId?: string
  toolCalls?: unknown[]
}
