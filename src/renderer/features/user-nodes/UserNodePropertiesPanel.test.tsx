// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { emptyUserNodeContract } from './userNodeContractDraft'
import { useUserNodeEditorStore } from './userNodeEditorStore'

vi.mock('./UserNodeEditorRunPanel', () => ({
  UserNodeEditorRunPanel: () => <div>Scope Oracle Panel</div>,
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('UserNodePropertiesPanel', () => {
  it('switches between contract and scope tabs', async () => {
    const { UserNodePropertiesPanel } = await import('./UserNodePropertiesPanel')
    document.body.innerHTML = ''
    useUserNodeEditorStore.setState({
      activePropertiesTab: 'contract',
      draft: { ...emptyUserNodeContract(), id: 'calc' },
    })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => { root.render(<UserNodePropertiesPanel />) })
    const scope = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Scope Oracle')
    await act(async () => scope?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(host.textContent).toContain('Scope Oracle Panel')
    expect(useUserNodeEditorStore.getState().activePropertiesTab).toBe('scope')
    await act(async () => root.unmount())
  })
})
