// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mockedVi = vi as typeof vi & { mock: (path: string, factory: () => unknown) => void }
const listModelsMock = vi.fn(async () => [{ id: 'qwen-plus', name: 'qwen-plus' }])
const api = {
  listModels: listModelsMock,
  saveSecret: vi.fn(async () => undefined),
}

mockedVi.mock('../api', () => api)

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  ;(listModelsMock as any).mockClear()
  ;((api.saveSecret as any)).mockClear()
  document.body.innerHTML = ''
})

describe('ProviderProfileForm', () => {
  it('resets stale provider fields and loads Qwen models with the draft secret', async () => {
    const { ProviderProfileForm } = await import('./ProviderProfileForm')
    const saves: Array<Record<string, unknown>> = []
    const onSave = vi.fn(async (body: Record<string, unknown>, profileId?: string) => {
      saves.push(body)
      return { id: profileId || 'profile-1', model: body.model }
    }) as any
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<ProviderProfileForm
        onCancel={() => undefined}
        onSave={onSave}
        profile={{ id: 'profile-1', name: 'Geoclaw', provider_kind: 'openrouter', auth_mode: 'api_key', base_url: 'https://openrouter.ai/api/v1', model: 'google/gemma-4-26b-a4b-it:free', stability: 'GA', is_default: true, has_secret: true }}
        providers={[
          { kind: 'openrouter', label: 'OpenRouter', stability: 'GA', base_url: 'https://openrouter.ai/api/v1', supports_oauth: false },
          { kind: 'qwen_model_studio', label: 'Qwen Model Studio', stability: 'Beta', base_url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', supports_oauth: false },
        ]}
      />)
    })
    const select = host.querySelector('select') as HTMLSelectElement
    const inputs = host.querySelectorAll('input')
    const baseUrl = inputs[1] as HTMLInputElement
    const model = inputs[2] as HTMLInputElement
    await act(async () => {
      select.value = 'qwen_model_studio'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(baseUrl.value).toBe('https://dashscope-intl.aliyuncs.com/compatible-mode/v1')
    expect(model.value).toBe('qwen-plus')
    const load = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Load Models')
    await act(async () => load?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(onSave.mock.calls.length).toBe(1)
    expect(saves[0]?.provider_kind).toBe('qwen_model_studio')
    expect((listModelsMock as any).mock.calls[0]).toEqual(['profile-1', undefined])
    await act(async () => root.unmount())
  })
})
