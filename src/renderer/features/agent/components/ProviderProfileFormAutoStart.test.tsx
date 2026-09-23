import { describe, expect, it } from 'vitest'
import ReactDOMServer from 'react-dom/server'
import { ProviderProfileForm } from './ProviderProfileForm'

const providers = [{ kind: 'llama_cpp', label: 'llama.cpp', stability: 'GA', base_url: 'http://127.0.0.1:8080/v1', supports_oauth: false } as const]

describe('ProviderProfileForm auto-start', () => {
  it('shows auto-start fields for llama_cpp profiles', () => {
    const html = ReactDOMServer.renderToString(
      <ProviderProfileForm
        onCancel={() => undefined}
        onSave={async () => ({})}
        profile={{ id: 'p-1', name: 'llama', provider_kind: 'llama_cpp', auth_mode: 'api_key', base_url: 'http://127.0.0.1:8080/v1', model: 'bonsai-2-27b', stability: 'GA', is_default: false, has_secret: false, auto_start: true, local_server_binary: '/usr/local/bin/llama-server', local_gguf_path: '/models/b.gguf' }}
        providers={[...providers]}
      />,
    )
    expect(html).toContain('Start local server automatically')
    expect(html).toContain('llama-server binary path')
  })

  it('hides auto-start fields for other providers', () => {
    const html = ReactDOMServer.renderToString(
      <ProviderProfileForm
        onCancel={() => undefined}
        onSave={async () => ({})}
        profile={null}
        providers={[{ kind: 'openrouter', label: 'OpenRouter', stability: 'GA', base_url: 'https://openrouter.ai/api/v1', supports_oauth: false }]}
      />,
    )
    expect(html).not.toContain('Start local server automatically')
  })
})
