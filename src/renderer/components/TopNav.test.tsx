// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it } from 'vitest'
import { defaultWorkspaceState } from '../stores/workspaceState'
import { useWorkspaceStore } from '../stores/workspaceStore'
import TopNav from './TopNav'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

interface LayoutNode {
  component?: string
  name?: string
  config?: unknown
  children?: LayoutNode[]
}

function findTab(layout: unknown, component: string): LayoutNode | null {
  const root = (layout as { layout?: LayoutNode } | undefined)?.layout
  const visit = (node: LayoutNode | undefined): LayoutNode | null => {
    if (!node) return null
    if (node.component === component) return node
    for (const child of node.children ?? []) {
      const match = visit(child)
      if (match) return match
    }
    return null
  }
  return visit(root)
}

describe('top nav', () => {
  beforeEach(() => {
    useWorkspaceStore.setState(defaultWorkspaceState())
  })

  it('replaces the Dashboard placeholder with a Depth Alignment launcher', async () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)

    await act(async () => {
      root.render(createElement(TopNav))
      await Promise.resolve()
    })

    expect(host.textContent).not.toContain('Dashboard')
    const button = Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Depth Alignment') as HTMLButtonElement
    expect(button).toBeTruthy()

    await act(async () => {
      button.click()
    })

    const tab = findTab(useWorkspaceStore.getState().workspaces[0]?.layout, 'depth_align')
    expect(tab).toBeTruthy()
    expect(tab?.name).toBe('Depth Alignment')
    expect(tab?.config).toEqual({ anchors: [], reference: null, target: null })

    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
