// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent } from '../../../../test-utils'
import { EntityPanel } from './EntityPanel'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const rows = [
  { id: 'GR', name: 'GR', satisfies: true },
  { id: 'RHOB', name: 'RHOB', satisfies: false },
]

function mount(node: ReactElement) {
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  act(() => root.render(node))
  return host
}

const button = (host: Element, label: string) =>
  [...host.querySelectorAll('button')].find((item) => item.textContent === label)

describe('EntityPanel selection', () => {
  it('always shows matching and non-matching rows', () => {
    const host = mount(
      <EntityPanel
        label="Curves"
        rows={rows}
        selected={[]}
        onToggle={() => {}}
        onSelectAll={() => {}}
        onClearAll={() => {}}
        matchingIds={['GR']}
      />,
    )
    expect(host.textContent).toContain('GR')
    expect(host.textContent).toContain('RHOB')
  })

  it('All selects every row in context, not just matching rows', () => {
    const onSelectAll = vi.fn()
    const host = mount(
      <EntityPanel
        label="Curves"
        rows={rows}
        selected={[]}
        onToggle={() => {}}
        onSelectAll={onSelectAll}
        onClearAll={() => {}}
        matchingIds={['GR']}
      />,
    )
    fireEvent.click(button(host, 'All')!)
    expect(onSelectAll).toHaveBeenCalledWith(['GR', 'RHOB'])
  })

  it('Match selects only requirement-matching rows', () => {
    const onSelectAll = vi.fn()
    const host = mount(
      <EntityPanel
        label="Curves"
        rows={rows}
        selected={[]}
        onToggle={() => {}}
        onSelectAll={onSelectAll}
        onClearAll={() => {}}
        matchingIds={['GR']}
      />,
    )
    fireEvent.click(button(host, 'Match')!)
    expect(onSelectAll).toHaveBeenCalledWith(['GR'])
  })
})
