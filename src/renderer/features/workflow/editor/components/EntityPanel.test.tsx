// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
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

const panel = (props?: { defaultShowAll?: boolean }) => (
  <EntityPanel
    label="Curves"
    rows={rows}
    selected={[]}
    onToggle={() => {}}
    onSelectAll={() => {}}
    onClearAll={() => {}}
    matchingIds={['GR']}
    defaultShowAll={props?.defaultShowAll}
  />
)

describe('EntityPanel default visibility', () => {
  it('hides non-matching rows by default', () => {
    const host = mount(panel())
    expect(host.textContent).toContain('GR')
    expect(host.textContent).not.toContain('RHOB')
  })

  it('shows all rows by default when defaultShowAll is set', () => {
    const host = mount(panel({ defaultShowAll: true }))
    expect(host.textContent).toContain('GR')
    expect(host.textContent).toContain('RHOB')
  })
})
