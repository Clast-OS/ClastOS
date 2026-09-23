const SECRETLESS_PROVIDER_KINDS = new Set(['ollama', 'vllm', 'llama_cpp'])

export const providerNeedsSecret = (providerKind: string) =>
  !SECRETLESS_PROVIDER_KINDS.has(providerKind)
