// @vitest-environment jsdom
import { act, useState, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { ScopeInlineMultiSelect } from './ScopeInlineMultiSelect'
import { ScopeSearchPicker } from './ScopeSearchPicker'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function MultiHarness() {
  const [selected, setSelected] = useState<string[]>([])
  return <ScopeInlineMultiSelect emptyLabel="All wells" options={['15/9-19', 'L05-06', 'L05-07']} selected={selected} onSetSelected={setSelected} />
}

function SingleHarness() {
  const [dataset, setDataset] = useState('')
  return <ScopeSearchPicker emptyLabel="Select zone dataset" options={['Formation Tops', 'Raw LAS']} value={dataset} onChange={setDataset} />
}

const click = (node: Element | null | undefined) => act(() => { node?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

function mount(node: ReactElement) {
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  act(() => root.render(node))
  return { host, root }
}

describe('Scope pickers', () => {
  it('updates multi-select summary as items are toggled', () => {
    const { host, root } = mount(<MultiHarness />)
    const trigger = () => host.querySelector('button')
    expect(trigger()?.textContent).toBe('All wells')
    click(trigger())
    click(Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'L05-06'))
    click(Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'L05-07'))
    expect(trigger()?.textContent).toBe('2 selected')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('applies a searchable single-select choice', () => {
    const { host, root } = mount(<SingleHarness />)
    const trigger = () => host.querySelector('button')
    expect(trigger()?.textContent).toBe('Select zone dataset')
    click(trigger())
    click(Array.from(host.querySelectorAll('button')).find((item) => item.textContent === 'Raw LAS'))
    expect(trigger()?.textContent).toBe('Raw LAS')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
