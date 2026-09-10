// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import type { VshaleRowOverride } from './vshaleConfig'
import { useVshaleOverrideHistory } from './useVshaleOverrideHistory'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Harness() {
  const [overrides, setOverrides] = useState<Record<string, VshaleRowOverride>>({})
  const history = useVshaleOverrideHistory(overrides, setOverrides, 'test')
  return <div>
    <button type="button" onClick={() => history.apply({ row_1: { gr_min_source: 'p5' } })}>apply</button>
    <button type="button" onClick={history.undo}>undo</button>
    <button type="button" onClick={history.redo}>redo</button>
    <span>{history.canUndo ? 'undo:on' : 'undo:off'}</span>
    <span>{history.canRedo ? 'redo:on' : 'redo:off'}</span>
    <span>{JSON.stringify(overrides)}</span>
  </div>
}

const click = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

describe('useVshaleOverrideHistory', () => {
  it('tracks apply, undo, and redo for row override state', () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<Harness />))
    const buttons = () => Array.from(host.querySelectorAll('button'))
    click(buttons()[0])
    expect(host.textContent).toContain('"gr_min_source":"p5"')
    expect(host.textContent).toContain('undo:on')
    click(buttons()[1])
    expect(host.textContent).toContain('{}')
    expect(host.textContent).toContain('redo:on')
    click(buttons()[2])
    expect(host.textContent).toContain('"gr_min_source":"p5"')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
