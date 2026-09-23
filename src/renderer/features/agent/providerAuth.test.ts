import { describe, expect, it } from 'vitest'
import { providerNeedsSecret } from './providerAuth'

describe('providerNeedsSecret', () => {
  it('does not require a secret for local llama.cpp server profiles', () => {
    expect(providerNeedsSecret('llama_cpp')).toBe(false)
  })

  it('keeps the other local server providers secretless', () => {
    expect(providerNeedsSecret('ollama')).toBe(false)
    expect(providerNeedsSecret('vllm')).toBe(false)
  })

  it('still requires secrets for hosted providers', () => {
    expect(providerNeedsSecret('openai_compatible')).toBe(true)
    expect(providerNeedsSecret('openrouter')).toBe(true)
  })
})
