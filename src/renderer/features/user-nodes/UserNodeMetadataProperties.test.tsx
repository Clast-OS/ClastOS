// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { emptyUserNodeContract } from './userNodeContractDraft'
import { useUserNodeEditorStore } from './userNodeEditorStore'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const change = (item: HTMLInputElement, value: string) => act(() => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
  setter?.call(item, value)
  item.dispatchEvent(new Event('input', { bubbles: true }))
  item.dispatchEvent(new Event('change', { bubbles: true }))
})

describe('UserNodeMetadataProperties', () => {
  it('edits persisted contract metadata', async () => {
    const { UserNodeMetadataProperties } = await import('./UserNodeMetadataProperties')
    document.body.innerHTML = ''
    useUserNodeEditorStore.setState({ draft: { ...emptyUserNodeContract(), id: 'calc' } })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => { root.render(<UserNodeMetadataProperties />) })
    const name = host.querySelectorAll('input')[1] as HTMLInputElement
    change(name, 'Calculator')
    expect(useUserNodeEditorStore.getState().draft?.name).toBe('Calculator')
    await act(async () => root.unmount())
  })
})
