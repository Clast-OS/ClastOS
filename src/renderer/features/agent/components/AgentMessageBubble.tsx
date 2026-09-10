import type { UiMessage } from '../types'
import { AgentMessageText } from './AgentMessageText'

export function AgentMessageBubble({ message }: { message: UiMessage }) {
  const isUser = message.role === 'user'
  const isError = message.role === 'error'
  return (
    <div
      className={`rounded-[6px] border p-3 ${
        isUser
          ? 'border-borderColor bg-[#0F1520]'
          : isError
          ? 'border-red-900/50 bg-red-950/30'
          : 'border-borderColor bg-[#11161F]'
      }`}
    >
      <div
        className={`mb-1 text-[11px] uppercase tracking-wide ${
          isError ? 'text-red-400' : isUser ? 'text-text-disabled' : 'text-agent'
        }`}
      >
        {isUser ? 'you' : isError ? 'error' : 'agent'}
      </div>
      <AgentMessageText content={message.content} />
    </div>
  )
}
