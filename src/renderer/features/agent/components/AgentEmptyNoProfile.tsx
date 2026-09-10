export function AgentEmptyNoProfile() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
      <div className="text-2xl">✦</div>
      <div className="text-sm font-medium text-white">No provider configured</div>
      <div className="text-xs text-text-muted">
        Go to Settings → Model Providers to add an Anthropic, OpenRouter, or
        Ollama profile, then come back.
      </div>
    </div>
  )
}
