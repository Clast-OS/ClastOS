// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { emptyUserNodeContract } from './userNodeContractDraft'
import { userNodeFixture } from './userNodeTestFixture'

const state = { calls: [] as unknown[] }
type Payload = { id: string; name: string; python_path: string; python_source: string; inputs: { id: string }[]; outputs: { id: string }[]; params: { id: string; default?: unknown }[] }

vi.mock('./api', () => ({
  runScopedUserNode: async () => undefined,
  saveProjectUserNode: async (payload: unknown) => {
    state.calls.push(payload)
    return { ...userNodeFixture, ...(payload as object) }
  },
}))

vi.mock('./SourceCodeEditor', () => ({
  SourceCodeEditor: ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
    <textarea aria-label={label} value={value} onChange={(event) => onChange(event.currentTarget.value)} />
  ),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const labeled = (host: HTMLElement, label: string) => host.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement

const change = (item: HTMLInputElement | HTMLTextAreaElement, value: string) => act(() => {
  const prototype = item.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
  setter?.call(item, value)
  item.dispatchEvent(new Event('input', { bubbles: true }))
  item.dispatchEvent(new Event('change', { bubbles: true }))
})
const click = (host: HTMLElement, title: string) => act(async () => {
  host.querySelector(`button[title="${title}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
})

describe('UserNodeContractForm', () => {
  it('saves a project contract payload', async () => {
    const { UserNodeContractForm } = await import('./UserNodeContractForm')
    document.body.innerHTML = ''; state.calls = []
    const saved: unknown[] = []
    let draft = { ...emptyUserNodeContract(), id: 'calc', name: 'Calculator', python_path: 'logic.py' }
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    const render = () => root.render(
      <UserNodeContractForm
        draft={draft}
        onCancel={() => undefined}
        onChange={(next) => { draft = next; render() }}
        onSaved={(node) => saved.push(node)}
      />,
    )
    await act(async () => { render() })
    const pythonEditor = host.querySelector('textarea[aria-label="Python source"]') as HTMLTextAreaElement
    const outputHeading = Array.from(host.querySelectorAll('h3')).find((item) => item.textContent === 'Python Output')
    expect(Boolean(outputHeading && pythonEditor.compareDocumentPosition(outputHeading) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    change(pythonEditor, "def run(context, inputs, params):\n    return {'summary': {'ok': True}}\n")
    await click(host, 'Add inputs')
    await click(host, 'Add outputs')
    await click(host, 'Add parameter')
    change(labeled(host, 'inputs id'), 'gr')
    change(labeled(host, 'outputs id'), 'vsh')
    change(labeled(host, 'Parameter id'), 'gr_clean')
    change(labeled(host, 'Default'), '-')
    expect(labeled(host, 'Default').value).toBe('-')
    change(labeled(host, 'Default'), '-30')
    await click(host, 'Save contract')
    const payload = state.calls[0] as Payload
    expect({ id: payload.id, name: payload.name, python_path: payload.python_path }).toEqual({ id: 'calc', name: 'Calculator', python_path: 'logic.py' })
    expect(payload.python_source).toContain('def run')
    expect([payload.inputs[0].id, payload.outputs[0].id, payload.params[0].id]).toEqual(['gr', 'vsh', 'gr_clean'])
    expect(payload.params[0].default).toBe(-30)
    expect(saved.length).toBe(1)
    await act(async () => root.unmount())
  })
})
