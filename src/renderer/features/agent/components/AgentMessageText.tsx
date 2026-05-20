export function cleanAgentText(value: string) {
  return value
    .replace(/\$\\text\{([^}]+)\}\$/g, '$1')
    .replace(/\$([0-9.,+-]+)\$/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^\s*\*\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function AgentMessageText({ content, className = 'text-sm' }: { content: string; className?: string }) {
  const text = cleanAgentText(content)
  return (
    <div className={`whitespace-pre-wrap leading-relaxed text-text-primary ${className}`}>
      {text || '\u00a0'}
    </div>
  )
}
