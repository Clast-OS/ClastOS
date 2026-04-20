const SECRETLESS_PROVIDER_KINDS = new Set(['ollama', 'vllm'])

export const providerNeedsSecret = (providerKind: string) =>
  !SECRETLESS_PROVIDER_KINDS.has(providerKind)
