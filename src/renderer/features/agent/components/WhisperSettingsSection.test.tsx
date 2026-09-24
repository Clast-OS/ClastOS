// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { WhisperSettingsSection } from './WhisperSettingsSection'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const whisperGetConfig = vi.fn(async () => ({ executable: 'whisper-cli', modelPath: '/models/ggml-small-q5_1.bin', language: 'auto' as const }))
const whisperSetConfig = vi.fn(async (config: unknown) => config)

Object.defineProperty(window, 'electronAPI', {
  value: { whisperGetConfig, whisperSetConfig },
  configurable: true,
})

afterEach(() => {
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

async function renderSection() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => { root.render(<WhisperSettingsSection />); await Promise.resolve() })
  return { host, root }
}

it('saves the selected dictation language', async () => {
  const { host, root } = await renderSection()
  expect(host.textContent).toContain('Voice Dictation')
  const language = host.querySelector('select[aria-label="Dictation language"]') as HTMLSelectElement
  expect(language).not.toBeNull()

  await act(async () => {
    language.focus()
    language.value = 'es'
    language.dispatchEvent(new Event('input', { bubbles: true }))
    language.dispatchEvent(new Event('change', { bubbles: true }))
    language.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })

  expect(whisperSetConfig).toHaveBeenCalledWith(expect.objectContaining({ language: 'es' }))
  await act(async () => root.unmount())
})
