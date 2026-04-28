// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { emptyUserNodeContract } from './userNodeContractDraft'
import { userNodeFixture } from './userNodeTestFixture'

const mockedVi = vi as typeof vi & {
  mock: (path: string, factory: () => unknown) => void
}
const state = {
  calls: [] as unknown[],
}

mockedVi.mock('./api', () => ({
  saveProjectUserNode: async (payload: unknown) => {
    state.calls.push(payload)
    return { ...userNodeFixture, ...(payload as object) }
  },
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
  state.calls = []
})

const input = (host: HTMLElement, index: number) => host.querySelectorAll('input')[index] as HTMLInputElement
const labeled = (host: HTMLElement, label: string) => host.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement

const change = (item: HTMLInputElement, value: string) => act(() => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
  setter?.call(item, value)
  item.dispatchEvent(new Event('input', { bubbles: true }))
  item.dispatchEvent(new Event('change', { bubbles: true }))
})
const changeText = (item: HTMLTextAreaElement, value: string) => act(() => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set
  setter?.call(item, value)
  item.dispatchEvent(new Event('input', { bubbles: true }))
  item.dispatchEvent(new Event('change', { bubbles: true }))
})

describe('UserNodeContractForm', () => {
  it('saves a project contract payload', async () => {
    const { UserNodeContractForm } = await import('./UserNodeContractForm')
    const saved: unknown[] = []
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => {
      root.render(<UserNodeContractForm initial={emptyUserNodeContract()} onCancel={() => undefined} onSaved={(node) => saved.push(node)} />)
    })
    change(input(host, 0), 'calc')
    change(input(host, 1), 'Calculator')
    change(input(host, 4), 'logic.py')
    const pythonEditor = host.querySelectorAll('textarea')[0] as HTMLTextAreaElement
    changeText(pythonEditor, "def run(context, inputs, params):\n    return {'summary': {'ok': True}}\n")
    await act(async () => {
      host.querySelector('button[title="Add inputs"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      host.querySelector('button[title="Add outputs"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      host.querySelector('button[title="Add parameter"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    change(labeled(host, 'inputs id'), 'gr')
    change(labeled(host, 'outputs id'), 'vsh')
    change(labeled(host, 'Parameter id'), 'gr_clean')
    await act(async () => {
      host.querySelector('button[title="Save contract"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect((state.calls[0] as { id: string }).id).toBe('calc')
    expect((state.calls[0] as { name: string }).name).toBe('Calculator')
    expect((state.calls[0] as { python_path: string }).python_path).toBe('logic.py')
    expect((state.calls[0] as { python_source: string }).python_source).toContain('def run')
    expect((state.calls[0] as { inputs: { id: string }[] }).inputs[0].id).toBe('gr')
    expect((state.calls[0] as { outputs: { id: string }[] }).outputs[0].id).toBe('vsh')
    expect((state.calls[0] as { params: { id: string }[] }).params[0].id).toBe('gr_clean')
    expect(saved.length).toBe(1)
    await act(async () => root.unmount())
  })
})
