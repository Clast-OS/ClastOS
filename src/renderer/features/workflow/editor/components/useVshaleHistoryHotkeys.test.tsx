// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { useVshaleHistoryHotkeys } from './useVshaleHistoryHotkeys'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Harness({ log }: { log: string[] }) {
  useVshaleHistoryHotkeys(() => log.push('undo'), () => log.push('redo'), true, true)
  return <input defaultValue="edit" />
}

describe('useVshaleHistoryHotkeys', () => {
  it('handles undo/redo shortcuts and ignores focused inputs', () => {
    const log: string[] = []
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<Harness log={log} />))
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })))
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true, bubbles: true })))
    const input = host.querySelector('input')
    act(() => input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })))
    expect(log).toEqual(['undo', 'redo'])
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
